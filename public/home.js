"use strict";

const hero = document.querySelector("#project-intro");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let fadeFrame = 0;

function updateHeroFade() {
  cancelAnimationFrame(fadeFrame);
  fadeFrame = requestAnimationFrame(() => {
    if (reduceMotion.matches) {
      hero.style.opacity = "1";
      return;
    }
    const fadeDistance = Math.max(hero.offsetHeight * 0.75, 1);
    hero.style.opacity = String(Math.max(0, 1 - window.scrollY / fadeDistance));
  });
}

window.addEventListener("scroll", updateHeroFade, { passive: true });
window.addEventListener("resize", updateHeroFade);
reduceMotion.addEventListener("change", updateHeroFade);
updateHeroFade();
