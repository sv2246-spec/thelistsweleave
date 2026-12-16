"use strict";

const hero = document.querySelector("#project-intro");
const firstScreen = document.querySelector(".home-first-screen");
const header = document.querySelector(".home-header");
const navLinks = [...header.querySelectorAll(".home-nav a")];
const delayedNavLinks = navLinks.filter((link) => !link.classList.contains("home-wordmark"));
const invitation = document.querySelector(".home-invitation");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let fadeFrame = 0;

function updateHomeScroll() {
  cancelAnimationFrame(fadeFrame);
  fadeFrame = requestAnimationFrame(() => {
    const introBottom = hero.getBoundingClientRect().bottom + window.scrollY;
    const shouldStick = window.scrollY > introBottom;
    if (header.classList.contains("is-scrolled") !== shouldStick) {
      const startPositions = new Map(navLinks.map((link) => [link, link.getBoundingClientRect()]));
      header.classList.toggle("is-scrolled", shouldStick);

      if (!reduceMotion.matches) {
        for (const link of navLinks) {
          const start = startPositions.get(link);
          const end = link.getBoundingClientRect();
          link.animate(
            [
              { transform: `translate(${start.left - end.left}px, ${start.top - end.top}px)` },
              { transform: "translate(0, 0)" }
            ],
            { duration: 650, easing: "ease-out" }
          );
        }
      }
    }

    const fadeDistance = Math.max(firstScreen.offsetHeight * 0.72, 1);
    const opacity = reduceMotion.matches ? 1 : Math.max(0, 1 - window.scrollY / fadeDistance);
    const scrollAfterIntro = Math.max(0, window.scrollY - introBottom);
    const navOpacity = reduceMotion.matches ? 1 : Math.min(1, 0.65 + (scrollAfterIntro / 240) * 0.35);
    navLinks.forEach((link) => {
      link.style.opacity = String(delayedNavLinks.includes(link) && !shouldStick ? 0 : shouldStick ? navOpacity : 0.65);
    });
    hero.style.opacity = String(opacity);
    invitation.style.opacity = String(opacity);
    invitation.style.pointerEvents = opacity > 0.05 ? "auto" : "none";
  });
}

window.addEventListener("scroll", updateHomeScroll, { passive: true });
window.addEventListener("resize", updateHomeScroll);
reduceMotion.addEventListener("change", updateHomeScroll);
if (document.fonts?.ready) document.fonts.ready.then(updateHomeScroll);
updateHomeScroll();
