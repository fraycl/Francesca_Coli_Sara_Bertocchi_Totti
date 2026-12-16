const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const text = document.getElementById("text");
const voiceEl = document.getElementById("voiceValue");
const weightEl = document.getElementById("weightValue");

let detector;
let weight = 100;

// i pesi delle parole che stai dicendo adesso
let weights = [];

// distanza tra due punti
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// trasforma un numero da un intervallo (a, b) a un altro (c, d), restando dentro c-d
function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

// le parole che stai dicendo adesso
const live = document.getElementById("live");

// crea una parola con il suo peso
function makeWord(word, wordWeight) {
  const span = document.createElement("span");
  span.textContent = word + " ";
  span.style.fontVariationSettings = `"ital" 0, "wdth" 0, "wght" ${wordWeight}`;
  return span;
}

// se il testo esce dal foglio, il foglio si svuota
function checkSpace() {
  if (text.scrollHeight > text.clientHeight) {
    text.textContent = "";
    text.appendChild(live);
  }
}

// la voce diventa testo
function startVoice() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    voiceEl.textContent = "Voice: usa Chrome";
    return;
  }

  const recognition = new Recognition();
  recognition.lang = "it-IT";
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onresult = (event) => {
    const result = event.results[event.results.length - 1];
    const words = result[0].transcript.trim().split(" ");

    // ogni parola nuova prende il peso di adesso
    while (weights.length < words.length) {
      weights.push(weight);
    }

    // mostro subito le parole
    live.textContent = "";
    for (let i = 0; i < words.length; i++) {
      live.appendChild(makeWord(words[i], weights[i]));
    }

    // frase finita: le parole restano sul foglio
    if (result.isFinal) {
      for (let i = 0; i < words.length; i++) {
        text.insertBefore(makeWord(words[i], weights[i]), live);
      }
      live.textContent = "";
      weights = [];
    }

    checkSpace();
  };

  recognition.onstart = () => {
    voiceEl.textContent = "Voice: listening";
  };
  recognition.onerror = (event) => {
    voiceEl.textContent = "Voice error: " + event.error;
  };
  // dopo un po' di silenzio si ferma: lo faccio ripartire
  recognition.onend = () => {
    weights = [];
    recognition.start();
  };

  recognition.start();
}

function drawFace(points) {
  ctx.fillStyle = "red";
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "cyan";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(points[10].x, points[10].y); // fronte
  ctx.lineTo(points[152].x, points[152].y); // mento
  ctx.stroke();
}

async function detect() {
  const faces = await detector.estimateFaces(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (const face of faces) {
    const points = face.keypoints;

    const faceSize = distance(points[10], points[152]) / canvas.height;
    weight = map(faceSize, 0.25, 0.65, 100, 900);

    weightEl.textContent = "Weight: " + Math.round(weight) + " (" + faceSize.toFixed(2) + ")";

    drawFace(points);
  }

  requestAnimationFrame(detect);
}

async function start() {
  startVoice();

  try {
    await tf.setBackend("webgl");
    await tf.ready();

    detector = await faceLandmarksDetection.createDetector(
      faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh,
      {
        runtime: "mediapipe",
        solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh",
        maxFaces: 1,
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
