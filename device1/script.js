const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const sheet = document.getElementById("sheet");
const grid = document.getElementById("grid");
const gridEl = document.getElementById("gridValue");
const weightEl = document.getElementById("weightValue");

// la lettera che riempie la griglia
const LETTER = "A";

// il modello guarda l'immagine non specchiata, quindi scambia destra e sinistra:
// se le mani ti sembrano invertite, scambia questi due nomi
const GRID_HAND = "Right"; // la tua mano sinistra
const WEIGHT_HAND = "Left"; // la tua mano destra

// le ossa della mano: coppie di punti da collegare con una linea
const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

let detector;
let columns = 0; // quante colonne ha la griglia adesso
let weight = 100; // il peso attuale del font


// distanza tra due punti
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// trasforma un numero da un intervallo (a, b) a un altro (c, d), restando dentro c-d
function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}


// ricostruisce la griglia con un nuovo numero di colonne
function buildGrid(newColumns) {
  columns = newColumns;
  const rows = Math.round(columns * 10 / 7);

  grid.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;
  grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;

  // la lettera è grande quanto l'altezza di una cella
  const size = sheet.clientHeight / rows * 0.8;

  grid.innerHTML = "";
  for (let i = 0; i < columns * rows; i++) {
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.textContent = LETTER;
    cell.style.fontSize = size + "px";
    grid.appendChild(cell);
  }
  applyWeight();
}

// applica il peso a tutte le lettere della griglia
function applyWeight() {
  for (const cell of grid.children) {
    cell.style.fontVariationSettings = `"ital" 0, "wdth" 0, "wght" ${weight}`;
  }
}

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

  ctx.fillStyle = "red";
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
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

  for (const hand of hands) {
    const points = hand.keypoints;

    const open = distance(points[4], points[8]) / distance(points[0], points[9]);

    if (hand.handedness === GRID_HAND) {
      const newColumns = Math.round(map(open, 0.15, 1.2, 1, 8));
      // ricostruisco la griglia solo se il numero di colonne cambia
      if (newColumns !== columns) buildGrid(newColumns);
      gridEl.textContent = "Grid: " + columns + " x " + Math.round(columns * 10 / 7) + " (" + open.toFixed(2) + ")";
    }

    if (hand.handedness === WEIGHT_HAND) {
      weight = map(open, 0.15, 1.2, 100, 900);
      applyWeight();
      weightEl.textContent = "Weight: " + Math.round(weight) + " (" + open.toFixed(2) + ")";
    }

    drawHand(points);
  }

  requestAnimationFrame(detect);
}

async function start() {
  // all'inizio la griglia ha 3 colonne
  buildGrid(3);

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
