import { Aquarium } from "./aquarium";
import "./style.css";

const canvas = document.getElementById("tank");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("Aquarium canvas not found");
}
const aquarium = new Aquarium(canvas);
const feedButton = document.getElementById("feed");
const addFishButton = document.getElementById("add-fish");
const hint = document.getElementById("hint");

let hintHidden = false;
function hideHint(): void {
  if (hintHidden) return;
  hintHidden = true;
  hint?.classList.add("hidden");
}

function updateAddFishButton(): void {
  if (!(addFishButton instanceof HTMLButtonElement)) return;
  const canAdd = aquarium.canAddFish();
  addFishButton.disabled = !canAdd;
  addFishButton.title = canAdd ? "魚を増やす" : "これ以上は増やせません";
}

feedButton?.addEventListener("click", () => {
  aquarium.feed();
  hideHint();
});

addFishButton?.addEventListener("click", () => {
  if (aquarium.addFish()) {
    updateAddFishButton();
  }
  hideHint();
});

canvas.addEventListener("pointerdown", hideHint);

updateAddFishButton();
window.setTimeout(hideHint, 7000);
