from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.api.deps import Session, Staff, StaffCtx
from app.models import Role, TaskState, User
from app.schemas.tasks import AssigneeOut, AssigneesIn, ProgressOut, TaskOut
from app.services.tasks import BY_KEY, TEMPLATES, Progress, TaskTemplate

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


def _visible(t: TaskTemplate, user: User, state: TaskState | None) -> bool:
    if user.has_any(Role.ADMIN):  # egasi va administrator hammasini ko'radi
        return True
    if state is not None and user.id in state.assignee_ids:
        return True
    return any(r in user.roles for r in t.roles)


async def _build(session: Session, ctx: StaffCtx) -> list[TaskOut]:
    states = {
        s.task_key: s
        for s in await session.scalars(select(TaskState).where(TaskState.tenant_id == ctx.tenant.id))
    }
    users = {u.id: u for u in await session.scalars(select(User).where(User.tenant_id == ctx.tenant.id))}
    now = datetime.now(UTC)
    out: list[TaskOut] = []
    dirty = False

    for t in TEMPLATES:
        state = states.get(t.key)
        if not _visible(t, ctx.user, state):
            continue
        progress: Progress | None = await t.auto(session, ctx.tenant, ctx.user) if t.auto else None
        status_ = state.status if state else "open"
        completed_at = state.completed_at if state else None
        completed_by = (
            users[state.completed_by_id].full_name if state and state.completed_by_id in users else None
        )

        if t.auto and progress is not None and not t.per_user:
            if progress.satisfied and status_ != "done":
                # Tizim o'zi aniqladi: arxivga tushadi, sana saqlanadi
                if state is None:
                    state = TaskState(tenant_id=ctx.tenant.id, task_key=t.key, assignee_ids=[])
                    session.add(state)
                    states[t.key] = state
                state.status, state.auto_completed, state.completed_at, state.completed_by_id = (
                    "done",
                    True,
                    now,
                    None,
                )
                status_, completed_at, completed_by, dirty = "done", now, None, True
            elif not progress.satisfied and state and state.status == "done" and state.auto_completed:
                # Orqaga qaytdi (masalan, yangi narxsiz mahsulot qo'shildi): qayta ochiladi
                state.status, state.auto_completed, state.completed_at = "open", False, None
                status_, completed_at, completed_by, dirty = "open", None, None, True
        elif t.per_user and progress is not None:
            status_ = "done" if progress.satisfied else "open"
            completed_at, completed_by = None, None

        assignee_ids = state.assignee_ids if state else []
        out.append(
            TaskOut(
                key=t.key,
                link=t.link,
                title=t.title,
                summary=t.summary,
                steps=t.steps,
                tips=t.tips,
                status=status_,
                progress=ProgressOut(done=progress.done, total=progress.total) if progress else None,
                auto=t.auto is not None,
                per_user=t.per_user,
                completed_at=completed_at,
                completed_by=completed_by,
                assignees=[
                    AssigneeOut(id=i, full_name=users[i].full_name) for i in assignee_ids if i in users
                ],
                assigned_to_me=ctx.user.id in assignee_ids,
            )
        )
    if dirty:
        await session.commit()
    return out


async def _state(
    session: Session, ctx: StaffCtx, key: str, *, lock: bool = True
) -> tuple[TaskTemplate, TaskState]:
    t = BY_KEY.get(key)
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "task_not_found")
    query = select(TaskState).where(TaskState.tenant_id == ctx.tenant.id, TaskState.task_key == key)
    state = await session.scalar(query.with_for_update() if lock else query)
    if state is None:
        state = TaskState(tenant_id=ctx.tenant.id, task_key=key, assignee_ids=[])
        session.add(state)
        await session.flush()
    return t, state


def _forbid_unless_admin(ctx: StaffCtx) -> None:
    if not ctx.user.has_any(Role.ADMIN):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")


@router.get("", response_model=list[TaskOut])
async def list_tasks(ctx: Staff, session: Session):
    return await _build(session, ctx)


@router.post("/{key}/complete", response_model=TaskOut)
async def complete_task(key: str, ctx: Staff, session: Session):
    """Qo'lda «Bajarildi». Ko'rishga ruxsati bor har kim yopa oladi (o'chmaydi, arxivga tushadi)."""
    t, state = await _state(session, ctx, key)
    if not _visible(t, ctx.user, state):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
    if t.per_user:
        raise HTTPException(status.HTTP_409_CONFLICT, "per_user_task")
    state.status, state.auto_completed = "done", False
    state.completed_at, state.completed_by_id = datetime.now(UTC), ctx.user.id
    await session.commit()
    return next(x for x in await _build(session, ctx) if x.key == key)


@router.post("/{key}/reopen", response_model=TaskOut)
async def reopen_task(key: str, ctx: Staff, session: Session):
    _forbid_unless_admin(ctx)
    _, state = await _state(session, ctx, key)
    state.status, state.auto_completed = "open", False
    state.completed_at = state.completed_by_id = None
    await session.commit()
    return next(x for x in await _build(session, ctx) if x.key == key)


@router.post("/{key}/dismiss", response_model=TaskOut)
async def dismiss_task(key: str, ctx: Staff, session: Session):
    """«Menga kerak emas» — arxivga o'tadi, o'chmaydi."""
    _forbid_unless_admin(ctx)
    _, state = await _state(session, ctx, key)
    state.status, state.auto_completed = "dismissed", False
    state.completed_at, state.completed_by_id = datetime.now(UTC), ctx.user.id
    await session.commit()
    return next(x for x in await _build(session, ctx) if x.key == key)


@router.put("/{key}/assignees", response_model=TaskOut)
async def set_assignees(key: str, body: AssigneesIn, ctx: Staff, session: Session):
    """Yordamchilarni tayinlash: ular shu vazifani o'z ro'yxatida ko'radi."""
    _forbid_unless_admin(ctx)
    t, state = await _state(session, ctx, key)
    if t.per_user:
        raise HTTPException(status.HTTP_409_CONFLICT, "per_user_task")
    ids = sorted(set(body.user_ids))
    valid = set(
        await session.scalars(
            select(User.id).where(User.tenant_id == ctx.tenant.id, User.is_active.is_(True), User.id.in_(ids))
        )
    )
    if set(ids) - valid:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "bad_assignee")
    state.assignee_ids = ids
    await session.commit()
    return next(x for x in await _build(session, ctx) if x.key == key)
