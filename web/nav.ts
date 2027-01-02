/** The header folds into a small pill when the page scrolls, and its mark slides to the section on screen. */
const FOLD_AT = 40;

export function startNav() {
	const top = document.querySelector<HTMLElement>(".top");
	const menu = document.querySelector<HTMLElement>("#menu");
	const mark = menu?.querySelector<HTMLElement>(".mark");
	const burger = document.querySelector<HTMLButtonElement>("#burger");
	if (!top || !menu || !mark || !burger) return;
	const links = [...menu.querySelectorAll("a")];
	const sections = links.map((link) => document.querySelector<HTMLElement>(link.hash));
	let current: HTMLAnchorElement | undefined;

	const place = () => {
		mark.style.opacity = current ? "1" : "0";
		if (!current) return;
		mark.style.width = `${current.offsetWidth}px`;
		mark.style.translate = `${current.offsetLeft}px 0`;
	};
	const update = () => {
		top.classList.toggle("folded", scrollY > FOLD_AT);
		const line = innerHeight * 0.4;
		const at = sections.findLastIndex(
			(section) => section && section.getBoundingClientRect().top < line,
		);
		if (links[at] === current) return;
		current?.removeAttribute("aria-current");
		current = links[at];
		current?.setAttribute("aria-current", "true");
		place();
	};
	const open = (isOpen: boolean) => {
		top.classList.toggle("open", isOpen);
		burger.setAttribute("aria-expanded", String(isOpen));
	};
	addEventListener("scroll", update, { passive: true });
	new ResizeObserver(place).observe(menu);
	burger.addEventListener("click", () => open(!top.classList.contains("open")));
	menu.addEventListener("click", () => open(false));
	addEventListener("keydown", ({ key }) => {
		if (key !== "Escape" || !top.classList.contains("open")) return;
		open(false);
		burger.focus();
	});
	document.addEventListener("pointerdown", (event) => {
		if (!event.composedPath().includes(top)) open(false);
	});
	update();
}
