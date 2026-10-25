"""
Vazifalar (ishga tushirish bo'yicha yo'riqnoma) shablonlari.

Shablonlar kodda — barcha mijozlar (tenantlar) uchun umumiy va hech qachon o'chirilmaydi.
Har tenantning holati `task_states` jadvalida. Yangi mijoz ulanganda u shu ro'yxatni
o'zining progressi bilan ko'radi. Yangi vazifa qo'shish uchun `TEMPLATES` ro'yxatiga
bitta element qo'shish kifoya.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Order, Product, Role, StockLevel, Tenant, User

Text = dict[str, str]  # {"uz": ..., "ru": ...}
Steps = dict[str, list[str]]


@dataclass(frozen=True)
class Progress:
    done: int
    total: int

    @property
    def satisfied(self) -> bool:
        return self.total > 0 and self.done >= self.total


AutoCheck = Callable[[AsyncSession, Tenant, User], Awaitable[Progress]]


@dataclass(frozen=True)
class TaskTemplate:
    key: str
    link: str
    title: Text
    summary: Text
    steps: Steps
    tips: Steps = field(default_factory=dict)
    #: Qaysi rollar bajaradi (egasi har doim ko'radi). Tayinlangan xodim ham ko'radi.
    roles: tuple[Role, ...] = ()
    #: Progressni tizim o'zi hisoblaydi; None — faqat qo'lda "Bajarildi" bilan yopiladi
    auto: AutoCheck | None = None
    #: True — holat har bir xodim uchun alohida hisoblanadi va saqlanmaydi
    per_user: bool = False


async def _active_products(session: AsyncSession, tenant: Tenant) -> tuple[int, int]:
    """(narxi bor, jami) faol mahsulotlar."""
    total = await session.scalar(
        select(func.count(Product.id)).where(Product.tenant_id == tenant.id, Product.is_active.is_(True))
    )
    priced = await session.scalar(
        select(func.count(Product.id)).where(
            Product.tenant_id == tenant.id, Product.is_active.is_(True), Product.price > 0
        )
    )
    return priced or 0, total or 0


async def check_prices(session: AsyncSession, tenant: Tenant, _user: User) -> Progress:
    priced, total = await _active_products(session, tenant)
    return Progress(priced, total)


async def check_stock(session: AsyncSession, tenant: Tenant, _user: User) -> Progress:
    _, total = await _active_products(session, tenant)
    counted = await session.scalar(
        select(func.count(func.distinct(StockLevel.product_id)))
        .join(Product, Product.id == StockLevel.product_id)
        .where(StockLevel.tenant_id == tenant.id, Product.is_active.is_(True))
    )
    return Progress(counted or 0, total)


async def check_staff(session: AsyncSession, tenant: Tenant, _user: User) -> Progress:
    others = await session.scalar(
        select(func.count(User.id)).where(User.tenant_id == tenant.id, User.is_active.is_(True))
    )
    return Progress(min(max((others or 1) - 1, 0), 1), 1)


async def check_bot(_s: AsyncSession, tenant: Tenant, _user: User) -> Progress:
    return Progress(1 if tenant.bot_username and tenant.bot_token else 0, 1)


async def check_card(_s: AsyncSession, tenant: Tenant, _user: User) -> Progress:
    return Progress(1 if tenant.payment_card_number else 0, 1)


async def check_telegram(_s: AsyncSession, _tenant: Tenant, user: User) -> Progress:
    return Progress(1 if user.telegram_id else 0, 1)


async def check_first_order(session: AsyncSession, tenant: Tenant, _user: User) -> Progress:
    any_order = await session.scalar(
        select(func.count(Order.id)).where(Order.tenant_id == tenant.id).limit(1)
    )
    return Progress(1 if any_order else 0, 1)


TEMPLATES: tuple[TaskTemplate, ...] = (
    TaskTemplate(
        key="connect_bot",
        link="/settings",
        roles=(Role.ADMIN,),
        auto=check_bot,
        title={"uz": "Telegram botni ulash", "ru": "Подключить Telegram-бота"},
        summary={
            "uz": "Mijozlaringiz do'konni sizning botingiz ichida ochadi.",
            "ru": "Ваши клиенты открывают магазин внутри вашего бота.",
        },
        steps={
            "uz": [
                "Telegram'da @BotFather ga kiring va /newbot buyrug'ini yuboring.",
                "Bot nomi va username'ini tanlang (username «bot» bilan tugashi shart).",
                "BotFather bergan tokenni Tezdukon yordamiga yuboring — biz botni do'koningizga ulaymiz.",
                "Tokenni hech kimga ko'rsatmang va ochiq chatga yozmang. Agar sizib chiqsa, BotFather'da /revoke qiling.",
            ],
            "ru": [
                "Откройте @BotFather в Telegram и отправьте команду /newbot.",
                "Выберите имя и username бота (username должен заканчиваться на «bot»).",
                "Отправьте токен от BotFather в поддержку Tezdukon — мы подключим бота к вашему магазину.",
                "Никому не показывайте токен и не пишите его в открытых чатах. Если он утёк — сделайте /revoke в BotFather.",
            ],
        },
    ),
    TaskTemplate(
        key="add_staff",
        link="/staff",
        roles=(Role.ADMIN,),
        auto=check_staff,
        title={"uz": "Xodimlarni qo'shish", "ru": "Добавить сотрудников"},
        summary={
            "uz": "Har bir xodim o'z telefon raqami bilan kiradi va faqat o'z ishini ko'radi.",
            "ru": "Каждый сотрудник входит по своему номеру и видит только свою работу.",
        },
        steps={
            "uz": [
                "«Xodimlar» bo'limida «Yangi xodim» tugmasini bosing.",
                "F.I.Sh., telefon raqami va boshlang'ich parolni kiriting.",
                "Rollarni belgilang: operator — buyurtma qabul qiladi, omborchi — omborni yuritadi, kuryer — yetkazadi, kassir — kassa va xarajatlar.",
                "Bir xodim bir nechta rolda ishlashi mumkin (masalan, kuryer va omborchi).",
                "Parolni xodimga o'zingiz bering; u keyin o'zgartirishni so'rashi mumkin.",
            ],
            "ru": [
                "В разделе «Сотрудники» нажмите «Новый сотрудник».",
                "Введите Ф.И.О., телефон и начальный пароль.",
                "Отметьте роли: оператор принимает заказы, кладовщик ведёт склад, курьер доставляет, кассир — касса и расходы.",
                "Один сотрудник может совмещать роли (например, курьер и кладовщик).",
                "Передайте пароль сотруднику лично; позже его можно сменить.",
            ],
        },
    ),
    TaskTemplate(
        key="fill_prices",
        link="/products?no_price=1",
        roles=(Role.ADMIN,),
        auto=check_prices,
        title={"uz": "Mahsulotlarga narx qo'yish", "ru": "Проставить цены товарам"},
        summary={
            "uz": "Narxi yo'q mahsulot mijozlarga ko'rinmaydi.",
            "ru": "Товар без цены не виден покупателям.",
        },
        steps={
            "uz": [
                "«Mahsulotlar» bo'limini oching va «Faqat narxsizlar» ni belgilang.",
                "Narx ustunidagi katakka summani so'mda yozing va Enter bosing — avtomatik saqlanadi.",
                "Eng ko'p sotiladigan mahsulotlardan boshlang — do'kon darhol to'lib boradi.",
                "Ko'rinishini o'chirish uchun qator oxiridagi ko'z belgisini bosing.",
            ],
            "ru": [
                "Откройте «Товары» и включите «Только без цены».",
                "Впишите сумму в сумах в ячейку цены и нажмите Enter — сохранится автоматически.",
                "Начните с самых ходовых товаров — магазин наполнится сразу.",
                "Чтобы скрыть товар из магазина, нажмите значок глаза в конце строки.",
            ],
        },
        tips={
            "uz": [
                "Narxlar ro'yxatingiz Excel'da bo'lsa, uni Tezdukon yordamiga yuboring — biz import qilamiz."
            ],
            "ru": ["Если прайс уже в Excel — отправьте его в поддержку Tezdukon, мы импортируем."],
        },
    ),
    TaskTemplate(
        key="fill_stock",
        link="/stock/entry",
        roles=(Role.WAREHOUSE, Role.ADMIN),
        auto=check_stock,
        title={
            "uz": "Omborni boshlang'ich qoldiq bilan to'ldirish",
            "ru": "Заполнить склад начальными остатками",
        },
        summary={
            "uz": "Ombordagi haqiqiy miqdorni bir marta kiritasiz — keyin tizim o'zi hisoblab boradi. Hamma mahsulotni bir kishi emas, bir nechta xodim bo'lib kiritgani yaxshi.",
            "ru": "Один раз вносите фактические остатки — дальше система считает сама. Лучше заполнять вдвоём-втроём, а не одному.",
        },
        steps={
            "uz": [
                "Ishni bo'lib oling: toifalar bo'yicha (sut mahsulotlari, pishloqlar, kolbasa...). Pastdagi «Yordamchi tayinlash» orqali xodimlarni qo'shing — vazifa ularning ro'yxatida ham paydo bo'ladi.",
                "«Tez kiritish» sahifasini oching va o'z toifangizni tanlang. Har bir mahsulot qarshisiga ombordagi haqiqiy miqdorni yozing; Enter — keyingi qatorga o'tadi.",
                "Dona mahsulotlarni dona hisobida, tarozida o'lchanadiganlarni kg hisobida kiriting. Qutilar bilan sanasangiz: qutilar soni × qutidagi dona.",
                "Omborda yo'q mahsulotga 0 yozing — shunda u «sanalgan» hisoblanadi va progress to'ladi.",
                "Yoki jadvalni CSV qilib yuklab oling, Excel'da to'ldiring va qaytarib yuklang — bir necha kishi bir vaqtda ishlashi mumkin.",
                "Oxirida «Saqlash» tugmasini bosing. Saqlangan qoldiqni keyin ham o'zgartirish mumkin; har bir o'zgarish jurnalda qoladi.",
            ],
            "ru": [
                "Разделите работу по категориям (молочка, сыры, колбасы...). Через «Назначить помощников» добавьте сотрудников — задача появится и в их списке.",
                "Откройте «Быстрый ввод» и выберите свою категорию. Напротив каждого товара впишите фактический остаток; Enter — следующая строка.",
                "Штучные товары вводите в штуках, весовые — в кг. Если считаете коробками: число коробок × штук в коробке.",
                "Если товара на складе нет — впишите 0: он считается «пересчитанным» и прогресс растёт.",
                "Или скачайте таблицу в CSV, заполните в Excel и загрузите обратно — так могут работать несколько человек сразу.",
                "В конце нажмите «Сохранить». Остатки можно менять и позже; каждое изменение остаётся в журнале.",
            ],
        },
        tips={
            "uz": [
                "Muddati bor mahsulotlar (sut, pishloq) uchun «Kirim» rejimini tanlab yaroqlilik muddatini kiriting.",
                "Avval eng tez aylanadigan mahsulotlarni kiriting — savdo shu bilan boshlanadi.",
            ],
            "ru": [
                "Для товаров со сроком годности (молочка, сыры) выберите режим «Приход» и укажите срок.",
                "Сначала вносите самые ходовые товары — с них начнутся продажи.",
            ],
        },
    ),
    TaskTemplate(
        key="payment_card",
        link="/settings",
        roles=(Role.ADMIN,),
        auto=check_card,
        title={"uz": "To'lov kartasini kiritish", "ru": "Указать карту для оплаты"},
        summary={
            "uz": "Kartaga to'lashni tanlagan mijozga shu karta ko'rsatiladi.",
            "ru": "Эта карта показывается клиентам, которые выбирают оплату переводом.",
        },
        steps={
            "uz": [
                "«Sozlamalar» → «To'lov» bo'limida karta raqami va egasining ismini kiriting.",
                "Mijoz o'tkazma qilgach chek suratini botga yuboradi — siz buyurtma sahifasida chekni ko'rib «To'landi» deb belgilaysiz.",
            ],
            "ru": [
                "В «Настройках» → «Оплата» введите номер карты и имя владельца.",
                "Клиент переводит деньги и отправляет фото чека боту — вы видите чек на странице заказа и отмечаете «Оплачен».",
            ],
        },
    ),
    TaskTemplate(
        key="delivery_settings",
        link="/settings",
        roles=(Role.ADMIN,),
        title={"uz": "Yetkazish narxi va minimal buyurtma", "ru": "Стоимость доставки и минимальный заказ"},
        summary={
            "uz": "Yetkazish haqi va eng kam buyurtma summasini belgilang.",
            "ru": "Задайте стоимость доставки и минимальную сумму заказа.",
        },
        steps={
            "uz": [
                "«Sozlamalar» → «Do'kon» bo'limini oching.",
                "«Yetkazish narxi» va «Minimal buyurtma summasi»ni so'mda kiriting (bepul yetkazish uchun 0).",
                "Saqlang va tayyor bo'lgach «Bajarildi» tugmasini bosing.",
            ],
            "ru": [
                "Откройте «Настройки» → «Магазин».",
                "Введите «Стоимость доставки» и «Минимальную сумму заказа» в сумах (0 — бесплатная доставка).",
                "Сохраните и нажмите «Готово».",
            ],
        },
    ),
    TaskTemplate(
        key="first_order",
        link="/orders/new",
        roles=(Role.ADMIN, Role.OPERATOR),
        auto=check_first_order,
        title={"uz": "Sinov buyurtmasini berib ko'rish", "ru": "Сделать тестовый заказ"},
        summary={
            "uz": "Haqiqiy mijozlardan oldin butun yo'lni o'zingiz sinab ko'ring.",
            "ru": "Прежде чем звать клиентов, пройдите весь путь сами.",
        },
        steps={
            "uz": [
                "Botingizni oching va pastdagi «Do'kon» tugmasini bosing.",
                "Bir-ikki mahsulotni savatga qo'shing va buyurtma bering.",
                "Panelda yangi buyurtmani ochib «Tasdiqlash» → «Yetkazildi» ni bosing; ombor qoldig'i kamayganini tekshiring.",
                "Sinov buyurtmasini «Bekor qilish» orqali yopsangiz, qoldiq o'z joyiga qaytadi.",
            ],
            "ru": [
                "Откройте бота и нажмите кнопку «Магазин» внизу.",
                "Добавьте пару товаров в корзину и оформите заказ.",
                "В панели откройте заказ, нажмите «Подтвердить» → «Доставлен»; проверьте, что остаток на складе уменьшился.",
                "Если отменить тестовый заказ, остаток вернётся на место.",
            ],
        },
    ),
    TaskTemplate(
        key="link_telegram",
        link="/",
        roles=(Role.ADMIN, Role.OPERATOR, Role.WAREHOUSE, Role.CASHIER),
        auto=check_telegram,
        per_user=True,
        title={"uz": "Telegram bildirishnomalarini ulash", "ru": "Подключить уведомления в Telegram"},
        summary={
            "uz": "Yangi buyurtma haqida botdan darhol xabar olasiz.",
            "ru": "Бот сразу сообщит о новом заказе.",
        },
        steps={
            "uz": [
                "«Bosh sahifa»dagi «Telegram bildirishnomalarini ulash» kartasida bot tugmasini bosing.",
                "Telegram ochilganda «Start» ni bosing — hisobingiz ulanadi.",
            ],
            "ru": [
                "На «Главной» в карточке «Подключить уведомления в Telegram» нажмите кнопку бота.",
                "В Telegram нажмите «Start» — аккаунт будет подключён.",
            ],
        },
    ),
)

BY_KEY = {t.key: t for t in TEMPLATES}
