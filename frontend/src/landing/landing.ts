// Landing harakatlari: til tanlovini eslab qolish, namuna savat, telefon qiyaligi, paydo bo‘lish.
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// nginx shu cookie bo‘yicha bosh sahifada tanlangan tilni ochadi.
document.querySelectorAll<HTMLAnchorElement>("[data-lang]").forEach((a) =>
  a.addEventListener("click", () => {
    document.cookie = `lang=${a.dataset.lang}; path=/; max-age=31536000; samesite=lax`;
  }),
);

const cart = document.querySelector<HTMLElement>("[data-cart]");
const sum = document.querySelector<HTMLElement>("[data-sum]");
let total = 0;
document.querySelectorAll<HTMLButtonElement>("[data-price]").forEach((button) =>
  button.addEventListener("click", () => {
    if (!cart || !sum) return;
    total += Number(button.dataset.price);
    sum.textContent = `${total.toLocaleString("ru-RU")} ${cart.dataset.som}`;
    cart.classList.remove("pop");
    void cart.offsetWidth; // animatsiyani qayta boshlash
    cart.classList.add("pop");
  }),
);

const phone = document.querySelector<HTMLElement>("[data-phone]");
if (phone && !still) {
  addEventListener("pointermove", (e) => {
    phone.style.transform = `rotateY(${(e.clientX / innerWidth - 0.65) * 30}deg) rotateX(${(0.5 - e.clientY / innerHeight) * 14}deg)`;
  });
}

const seen = new IntersectionObserver((entries) =>
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("in");
    seen.unobserve(entry.target);
  }),
);
document.documentElement.classList.add("js");
document.querySelectorAll(".reveal").forEach((el) => seen.observe(el));
