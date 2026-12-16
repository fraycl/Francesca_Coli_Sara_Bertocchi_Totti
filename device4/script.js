const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const sheet = document.getElementById("sheet");
const glyph = document.querySelector(".glyph");
const italicEl = document.getElementById("italicValue");
const weightEl = document.getElementById("weightValue");

let detector;

// trasforma un numero da un intervallo (a, b) a un altro (c, d), restando dentro c-d
function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

// disegna lo scheletro (linee bianche), i punti in rosso e il centro delle spalle in verde
function drawBody(points, center) {
  ctx.strokeStyle = "white";
  ctx.lineWidth = 3;
  const pairs = poseDetection.util.getAdjacentPairs(poseDetection.SupportedModels.MoveNet);
  for (const [i, j] of pairs) {
    if (points[i].score < 0.3 || points[j].score < 0.3) continue;
    ctx.beginPath();
    ctx.moveTo(points[i].x, points[i].y);
    ctx.lineTo(points[j].x, points[j].y);
    ctx.stroke();
  }

  ctx.fillStyle = "red";
  for (const p of points) {
    if (p.score < 0.3) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "lime";
  ctx.beginPath();
  ctx.arc(center.x, center.y, 10, 0, Math.PI * 2);
  ctx.fill();
}

async function detect() {
  const poses = await detector.estimatePoses(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  italicEl.textContent = "Lean: no body";
  weightEl.textContent = "Weight: no body";

  for (const pose of poses) {
    const points = pose.keypoints;

    const leftShoulder = points[5];
    const rightShoulder = points[6];
    const leftWrist = points[9];
    const rightWrist = points[10];
    const leftHip = points[11];
    const rightHip = points[12];

    if (leftShoulder.score < 0.3 || rightShoulder.score < 0.3) {
      drawBody(points, { x: -100, y: -100 });
      continue;
    }

    // Centro delle spalle e larghezza spalle
    const shoulderCenter = {
      x: (leftShoulder.x + rightShoulder.x) / 2,
      y: (leftShoulder.y + rightShoulder.y) / 2,
    };
    const shoulderWidth = Math.hypot(
      leftShoulder.x - rightShoulder.x,
      leftShoulder.y - rightShoulder.y
    );

    // 1. SBILANCIAMENTO DEL BUSTO A SPECCHIO (Destra / Sinistra)
    let referenceX = points[0].x;
    let invertDirection = -1;

    if (leftHip.score > 0.3 && rightHip.score > 0.3) {
      referenceX = (leftHip.x + rightHip.x) / 2;
      invertDirection = 1;
    }

    const leanRatio = ((referenceX - shoulderCenter.x) / shoulderWidth) * invertDirection;
    const skewAngle = map(leanRatio, -0.55, 0.55, 35, -35);

    // 2. APERTURA BRACCIA -> SPESSORE (Thin 100 -> Bold 900)
    let armRatio = 1.0;
    if (leftWrist.score > 0.3 && rightWrist.score > 0.3) {
      const wristSpan = Math.abs(leftWrist.x - rightWrist.x);
      armRatio = wristSpan / shoulderWidth;
    } else if (points[7].score > 0.3 && points[8].score > 0.3) {
      const elbowSpan = Math.abs(points[7].x - points[8].x);
      armRatio = elbowSpan / shoulderWidth;
    }

    const weight = map(armRatio, 1.1, 2.8, 100, 900);
    glyph.style.fontVariationSettings = `"ital" 0, "wdth" 0, "wght" ${weight}`;

    const maxWidth = sheet.clientWidth * 0.92;
    const maxHeight = sheet.clientHeight * 0.92;
    const glyphW = glyph.offsetWidth;
    const glyphH = glyph.offsetHeight;
    const skewRad = (Math.abs(skewAngle) * Math.PI) / 180;

    // Larghezza totale occupata dopo lo skewX
    const skewedWidth = glyphW + glyphH * Math.tan(skewRad);

    const safeScale = Math.min(1, maxWidth / skewedWidth, maxHeight / glyphH);

    glyph.style.transform = `scale(${safeScale.toFixed(3)}) skewX(${skewAngle.toFixed(1)}deg)`;

    italicEl.textContent = `Lean: ${skewAngle.toFixed(1)}°`;
    weightEl.textContent = `Weight: ${Math.round(weight)} (arms: ${armRatio.toFixed(2)})`;

    drawBody(points, shoulderCenter);
  }

  requestAnimationFrame(detect);
}

async function start() {
  try {
    await tf.setBackend("webgl");
    await tf.ready();

    detector = await poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, {
      modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
    });

    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
    video.addEventListener("loadeddata", () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      detect();
    });
  } catch (error) {
    italicEl.textContent = "Error: " + error.message;
  }
}

start();