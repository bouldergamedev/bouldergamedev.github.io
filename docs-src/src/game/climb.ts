import { initGame } from "./game";

const climb = document.querySelector<HTMLElement>(".mountain-experience");

if (climb) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;

    observer.disconnect();
    const controls = climb.querySelector<HTMLElement>(".game-controls");
    initGame(climb);
    if (controls) controls.hidden = false;
  });
  observer.observe(climb);
}
