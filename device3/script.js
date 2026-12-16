const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const sheet = document.getElementById("sheet");
const weightEl = document.getElementById("weightValue");
const spacingEl = document.getElementById("spacingValue");

// il modello guarda l'immagine non specchiata, quindi scambia destra e sinistra:
const WEIGHT_HAND = "Right";
const SPACING_HAND = "Left";

const WORD = "ISIA";
const GAPS = WORD.length - 1; // 3 spazi tra le 4 lettere

// le ossa della mano: coppie di punti da collegare con una linea
const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

let detector;
let maxSpacingPx = 0;

// distanza tra due punti
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// trasforma un numero da un intervallo (a, b) a un altro (c, d), restando dentro c-d
function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

function populateSheet() {
  sheet.innerHTML = "";
  const firstRow = document.createElement("div");
  firstRow.className = "glyph";
  firstRow.textContent = WORD;
  sheet.appendChild(firstRow);

  const style = getComputedStyle(sheet);
  const innerHeight =
    sheet.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const rowHeight = firstRow.getBoundingClientRect().height || 1;
  const count = Math.max(1, Math.floor(innerHeight / rowHeight));

  for (let i = 1; i < count; i++) {
    sheet.appendChild(firstRow.cloneNode(true));
  }

  const maxInnerWidth =
    sheet.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const ruler = firstRow.cloneNode(true);
  ruler.style.transition = "none";
  ruler.style.letterSpacing = "0px";
  ruler.style.paddingLeft = "0px";
  ruler.style.fontVariationSettings = '"ital" 0, "wdth" 0, "wght" 900';
  sheet.appendChild(ruler);
  const boldWordWidth = ruler.getBoundingClientRect().width;
  ruler.remove();

  maxSpacingPx = Math.max(0, (maxInnerWidth - boldWordWidth) / GAPS);
}

window.addEventListener("resize", populateSheet);
populateSheet();

// disegna la mano: linee bianche, punti rossi, numeri verdi, linea verde pollice-indice
function drawHand(points) {
  ctx.strokeStyle = "white";
  ctx.lineWidth = 2;
  for (const bone of BONES) {
    const start = points[bone[0]];
    const end = points[bone[1]];
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    ctx.fillStyle = "red";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();

    // il canvas è specchiato, quindi giriamo il testo per leggerlo dritto
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(-1, 1);
    ctx.fillStyle = "lime";
    ctx.font = "10px Helvetica";
    ctx.fillText(i, 5, -5);
    ctx.restore();
  }

  ctx.strokeStyle = "lime";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(points[4].x, points[4].y); // punta del pollice
  ctx.lineTo(points[8].x, points[8].y); // punta dell'indice
  ctx.stroke();
}

async function detect() {
  const hands = await detector.estimateHands(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  weightEl.textContent = "Weight: -";
  spacingEl.textContent = "Spacing: -";

  for (const hand of hands) {
    const points = hand.keypoints;

    // la grandezza della mano: dal polso (0) alla base del dito medio (9)
    const handSize = distance(points[0], points[9]);

    // quanto sono aperti pollice (4) e indice (8), diviso la grandezza della mano
    const open = distance(points[4], points[8]) / handSize;

    if (hand.handedness === WEIGHT_HAND) {
      const weight = map(open, 0.18, 1.15, 100, 900);
      sheet.style.setProperty("--wght", weight.toFixed(0));
      weightEl.textContent = "Weight: " + Math.round(weight) + " (" + open.toFixed(2) + ")";
    }

    if (hand.handedness === SPACING_HAND) {
      const ratio = map(open, 0.25, 1.15, 0, 1);
      const appliedPx = ratio * maxSpacingPx;
      sheet.style.setProperty("--ls", appliedPx.toFixed(2) + "px");
      spacingEl.textContent =
        "Spacing: " + Math.round(ratio * 100) + "% (" + open.toFixed(2) + ")";
    }

    drawHand(points);
  }

  requestAnimationFrame(detect);
}

async function start() {
  try {
    await tf.setBackend("webgl");
    await tf.ready();

    detector = await handPoseDetection.createDetector(
      handPoseDetection.SupportedModels.MediaPipeHands,
      {
        runtime: "mediapipe",
        solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/hands",
        modelType: "full",
        maxHands: 2,
      },
    );

    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
    video.addEventListener("loadeddata", () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      detect();
    });
  } catch (error) {
    weightEl.textContent = "Error: " + error.message;
  }
}

start();