"""Raqamli identifikatorlarni UUIDv7 ga o'tkazish

Mavjud yozuvlar saqlanadi: har eski id uchun yangi UUID yaratiladi (tartib o'zgarmaydi)
va barcha bog'lanishlar shu moslik bo'yicha yangilanadi. Orqaga qaytarish — zaxira nusxadan.

Revision ID: 9c1f4b7a2d10
Revises: 6f8d2a4c1b3e
"""

import sqlalchemy as sa

from alembic import op

revision = "9c1f4b7a2d10"
down_revision = "6f8d2a4c1b3e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = [t for t in insp.get_table_names() if t != "alembic_version"]
    fks = bind.execute(
        sa.text(
            "SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid), confrelid::regclass::text, "
            "(SELECT attname FROM pg_attribute WHERE attrelid = conrelid AND attnum = conkey[1]) "
            "FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace"
        )
    ).fetchall()

    op.add_column("customers", sa.Column("legacy_id", sa.BigInteger(), nullable=True))
    op.execute("UPDATE customers SET legacy_id = id")

    op.execute("CREATE TABLE _id_map (tbl text, old bigint, new uuid NOT NULL, PRIMARY KEY (tbl, old))")
    for t in tables:
        op.execute(
            f"""
            INSERT INTO _id_map
            SELECT '{t}', id, (
                lpad(to_hex((extract(epoch FROM now()) * 1000)::bigint - 1000 + n / 4096), 12, '0')
                || '7' || lpad(to_hex(n % 4096), 3, '0')
                || '8' || substr(replace(gen_random_uuid()::text, '-', ''), 18, 15)
            )::uuid
            FROM (SELECT id, row_number() OVER (ORDER BY id) AS n FROM "{t}") s
            """
        )
    op.execute(
        "CREATE FUNCTION _map_id(t text, o bigint) RETURNS uuid LANGUAGE sql STABLE "
        "AS 'SELECT new FROM _id_map WHERE tbl = t AND old = o'"
    )
    op.execute(
        "CREATE FUNCTION _map_ids(t text, o bigint[]) RETURNS uuid[] LANGUAGE sql STABLE AS "
        "'SELECT coalesce(array_agg(m.new ORDER BY x.n), ''{}''::uuid[]) "
        "FROM unnest(o) WITH ORDINALITY x(old, n) JOIN _id_map m ON m.tbl = t AND m.old = x.old'"
    )

    for table, name, *_ in fks:
        op.execute(f'ALTER TABLE {table} DROP CONSTRAINT "{name}"')

    refs = {(table, column): target for table, _, _, target, column in fks}
    for t in tables:
        changes = ["ALTER COLUMN id DROP DEFAULT", f"ALTER COLUMN id TYPE uuid USING _map_id('{t}', id)"]
        changes += [
            f"ALTER COLUMN {column} TYPE uuid USING _map_id('{target}', {column})"
            for (table, column), target in refs.items()
            if table == t
        ]
        op.execute(f'ALTER TABLE "{t}" ' + ", ".join(changes))
        op.execute(f'DROP SEQUENCE IF EXISTS "{t}_id_seq"')

    op.execute(
        "ALTER TABLE task_states ALTER COLUMN assignee_ids DROP DEFAULT, "
        "ALTER COLUMN assignee_ids TYPE uuid[] USING _map_ids('users', assignee_ids), "
        "ALTER COLUMN assignee_ids SET DEFAULT '{}'"
    )

    for table, name, definition, *_ in fks:
        op.execute(f'ALTER TABLE {table} ADD CONSTRAINT "{name}" {definition}')

    op.execute("DROP FUNCTION _map_ids(text, bigint[])")
    op.execute("DROP FUNCTION _map_id(text, bigint)")
    op.execute("DROP TABLE _id_map")


def downgrade() -> None:
    raise NotImplementedError("UUID'dan raqamga qaytish yo'q — zaxira nusxadan tiklang")
