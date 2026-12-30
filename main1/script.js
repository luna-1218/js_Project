/* ==========================================================================

   1. 오디오 시스템

   ========================================================================== */

const canvas = document.getElementById("gameCanvas");

const ctx = canvas.getContext("2d");

let settings = { bgm: true, sfx: true, volume: 0.7 };

let highScore = localStorage.getItem("sube_highscore") || 0;

document.getElementById("main-highscore").innerText =
  Number(highScore).toLocaleString();

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

let bgmInterval = null;

function playSound(type) {
  if (!settings.sfx) return;

  try {
    if (audioCtx.state === "suspended") audioCtx.resume();

    const osc = audioCtx.createOscillator();

    const gain = audioCtx.createGain();

    osc.connect(gain);

    gain.connect(audioCtx.destination);

    gain.gain.value = settings.volume * 0.1;

    if (type === "jump") {
      osc.frequency.setValueAtTime(160, audioCtx.currentTime);

      osc.frequency.exponentialRampToValueAtTime(
        380,

        audioCtx.currentTime + 0.1,
      );

      osc.start();

      osc.stop(audioCtx.currentTime + 0.1);
    } else if (type === "item") {
      osc.frequency.setValueAtTime(300, audioCtx.currentTime);

      osc.frequency.setValueAtTime(500, audioCtx.currentTime + 0.08);

      osc.start();

      osc.stop(audioCtx.currentTime + 0.16);
    } else if (type === "hit") {
      osc.type = "sawtooth";

      osc.frequency.setValueAtTime(110, audioCtx.currentTime);

      osc.frequency.linearRampToValueAtTime(
        40,

        audioCtx.currentTime + 0.18,
      );

      osc.start();

      osc.stop(audioCtx.currentTime + 0.18);
    } else if (type === "bad") {
      osc.type = "square";

      osc.frequency.setValueAtTime(200, audioCtx.currentTime);

      osc.frequency.setValueAtTime(100, audioCtx.currentTime + 0.1);

      osc.start();

      osc.stop(audioCtx.currentTime + 0.2);
    }
  } catch (e) {}
}

function startBGM() {
  if (!settings.bgm || bgmInterval) return;

  const notes = [261.63, 293.66, 329.63, 392.0];

  let step = 0;

  bgmInterval = setInterval(() => {
    if (gameState !== "PLAYING") return;

    try {
      if (audioCtx.state === "suspended") audioCtx.resume();

      const osc = audioCtx.createOscillator();

      const gain = audioCtx.createGain();

      osc.type = "triangle";

      osc.frequency.setValueAtTime(
        notes[step % notes.length],

        audioCtx.currentTime,
      );

      gain.gain.setValueAtTime(
        settings.volume * 0.025,

        audioCtx.currentTime,
      );

      gain.gain.exponentialRampToValueAtTime(
        0.001,

        audioCtx.currentTime + 0.18,
      );

      osc.connect(gain);

      gain.connect(audioCtx.destination);

      osc.start();

      osc.stop(audioCtx.currentTime + 0.18);

      step++;
    } catch (e) {}
  }, 250);
}

function stopBGM() {
  if (bgmInterval) {
    clearInterval(bgmInterval);

    bgmInterval = null;
  }
}

/* ==========================================================================

   2. 게임 상태 & 오브젝트

   ========================================================================== */

let gameState = "MENU";

let stage = 1;

let score = 0;

let lives = 4;

let stageTimeLeft = 45;

let totalSurvivalSeconds = 0;

let itemsCollected = 0;

let timerInterval = null;

const player = {
  x: 185,

  y: 488,

  width: 26,

  height: 32,

  vx: 0,

  vy: 0,

  speed: 4.5,

  isGrounded: false,

  jumpPower: 11,

  shield: false,

  speedBuffTimer: 0,

  confusedTimer: 0,

  reset: function () {
    this.x = 185;

    this.y = 488;

    this.vx = 0;

    this.vy = 0;

    this.speed = 4.5;

    this.shield = false;

    this.speedBuffTimer = 0;

    this.confusedTimer = 0;
  },
};

const keys = { left: false, right: false, up: false };

let obstacles = [];

let items = [];

let spikes = {
  active: false,

  warning: false,

  warningTimer: 0,

  activeTimer: 0,

  cooldownTimer: 0,
};

let spawnTimer = 0;

let itemSpawnTimer = 0;

/* 터치 지원 */

function setupTouchEvents() {
  const bindTouch = (id, keyName) => {
    const el = document.getElementById(id);

    el.addEventListener("touchstart", (e) => {
      e.preventDefault();

      keys[keyName] = true;

      if (keyName === "up" && player.isGrounded) {
        player.vy = -player.jumpPower;

        player.isGrounded = false;

        playSound("jump");
      }
    });

    el.addEventListener("touchend", (e) => {
      e.preventDefault();

      keys[keyName] = false;
    });
  };

  bindTouch("btn-touch-left", "left");

  bindTouch("btn-touch-right", "right");

  bindTouch("btn-touch-jump", "up");
}

setupTouchEvents();

window.addEventListener("keydown", (e) => {
  if (
    e.key === "Escape" &&
    (gameState === "PLAYING" || gameState === "PAUSED")
  ) {
    if (gameState === "PLAYING") pauseGame();
    else resumeGame();
  }

  if (gameState !== "PLAYING") return;

  if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft") keys.left = true;

  if (e.key === "d" || e.key === "D" || e.key === "ArrowRight")
    keys.right = true;

  if (
    (e.key === "w" || e.key === "W" || e.key === "ArrowUp") &&
    player.isGrounded
  ) {
    player.vy = -player.jumpPower;

    player.isGrounded = false;

    playSound("jump");
  }
});

window.addEventListener("keyup", (e) => {
  if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft")
    keys.left = false;

  if (e.key === "d" || e.key === "D" || e.key === "ArrowRight")
    keys.right = false;
});

function showScreen(screenId) {
  document

    .querySelectorAll(".overlay-screen")

    .forEach((s) => s.classList.add("hidden"));

  if (screenId) {
    document.getElementById(screenId).classList.remove("hidden");
  }
}

function updateVolume(val) {
  settings.volume = val / 100;
}

function toggleBGM() {
  settings.bgm = !settings.bgm;

  document.getElementById("btn-bgm").innerText = settings.bgm ? "ON" : "OFF";

  if (!settings.bgm) stopBGM();
  else if (gameState === "PLAYING") startBGM();
}

function toggleSFX() {
  settings.sfx = !settings.sfx;

  document.getElementById("btn-sfx").innerText = settings.sfx ? "ON" : "OFF";
}

function saveSettings() {
  showScreen(gameState === "PAUSED" ? "pause-screen" : "main-menu");
}

function goToMain() {
  gameState = "MENU";

  clearInterval(timerInterval);

  stopBGM();

  document.getElementById("hud").classList.add("hidden");

  document.getElementById("touch-controls").classList.add("hidden");

  showScreen("main-menu");
}

/* ==========================================================================

   3. 게임 루프 및 스토어 로직

   ========================================================================== */

function startGame() {
  score = 0;

  stage = 1;

  totalSurvivalSeconds = 0;

  itemsCollected = 0;

  player.reset();

  document.getElementById("hud").classList.remove("hidden");

  if ("ontouchstart" in window) {
    document.getElementById("touch-controls").classList.remove("hidden");
  }

  startStage(1);
}

function restartGame() {
  startGame();
}

function startStage(stageNum) {
  stage = stageNum;

  obstacles = [];

  items = [];

  spikes = {
    active: false,

    warning: false,

    warningTimer: 0,

    activeTimer: 0,

    cooldownTimer: 0,
  };

  player.reset();

  if (stage === 1) {
    lives = 4;

    stageTimeLeft = 45;
  } else if (stage === 2) {
    lives = 3;

    stageTimeLeft = 60;
  } else if (stage === 3) {
    lives = 2;

    stageTimeLeft = 999;
  }

  updateHUD();

  gameState = "STAGE_TRANSITION";

  showScreen("stage-screen");

  document.getElementById("stage-title").innerText = `⚠ STAGE ${stage} ⚠`;

  document.getElementById("stage-lives").innerText = "❤️".repeat(lives);

  let desc = "";

  if (stage === 1) desc = "똥현이가 천천히 떨어집니다.";
  else if (stage === 2)
    desc = "낙하 속도가 빨라지며 디버프 아이템이 등장합니다!";
  else if (stage === 3)
    desc = "바닥 가시 주의! 경고 후 가시가 순간 발사됩니다!";

  document.getElementById("stage-desc").innerText = desc;

  let count = 3;

  document.getElementById("stage-countdown").innerText = count;

  let cdInterval = setInterval(() => {
    count--;

    if (count > 0) {
      document.getElementById("stage-countdown").innerText = count;
    } else {
      clearInterval(cdInterval);

      showScreen(null);

      gameState = "PLAYING";

      startTimer();

      startBGM();
    }
  }, 1000);
}

function startTimer() {
  clearInterval(timerInterval);

  timerInterval = setInterval(() => {
    if (gameState !== "PLAYING") return;

    totalSurvivalSeconds++;

    score += 10;

    if (stage < 3) {
      stageTimeLeft--;

      if (stageTimeLeft <= 0) {
        score += 500;

        startStage(stage + 1);
      }
    }

    updateHUD();
  }, 1000);
}

function updateHUD() {
  document.getElementById("hud-lives").innerText = "❤️".repeat(
    Math.max(0, lives),
  );

  document.getElementById("hud-stage").innerText = stage;

  document.getElementById("hud-timer").innerText =
    stage === 3 ? "∞" : stageTimeLeft;

  document.getElementById("hud-score").innerText = score.toLocaleString();
}

function pauseGame() {
  gameState = "PAUSED";

  stopBGM();

  showScreen("pause-screen");
}

function resumeGame() {
  showScreen(null);

  gameState = "PLAYING";

  startBGM();
}

/* ==========================================================================

   4. 물리 업데이트 (Update)

   ========================================================================== */

function update() {
  if (gameState !== "PLAYING") return;

  // 플레이어 좌우 이동

  let moveDir = 0;

  if (keys.left) moveDir -= 1;

  if (keys.right) moveDir += 1;

  if (player.confusedTimer > 0) moveDir *= -1;

  let currentSpeed = player.speed;

  if (player.speedBuffTimer > 0) currentSpeed *= 1.35;

  player.vx = moveDir * currentSpeed;

  player.x += player.vx;

  if (player.x < 0) player.x = 0;

  if (player.x + player.width > canvas.width)
    player.x = canvas.width - player.width;

  // 중력 및 점프

  player.vy += 0.5;

  player.y += player.vy;

  const groundLevel = 488;

  if (player.y >= groundLevel) {
    player.y = groundLevel;

    player.vy = 0;

    player.isGrounded = true;
  }

  if (player.speedBuffTimer > 0) player.speedBuffTimer--;

  if (player.confusedTimer > 0) player.confusedTimer--;

  // 똥현이 생성 및 고정 속도 낙하 (부드러운 이동)

  spawnTimer++;

  let spawnRate = stage === 1 ? 35 : stage === 2 ? 22 : 14;

  if (spawnTimer > spawnRate) {
    spawnTimer = 0;

    let speedMin = stage === 1 ? 2.5 : stage === 2 ? 4.5 : 6.0;

    let speedMax = stage === 1 ? 4.0 : stage === 2 ? 6.5 : 9.0;

    obstacles.push({
      x: Math.random() * (canvas.width - 26),

      y: -30,

      width: 26,

      height: 26,

      speed: speedMin + Math.random() * (speedMax - speedMin),
    });
  }

  for (let i = obstacles.length - 1; i >= 0; i--) {
    let obs = obstacles[i];

    obs.y += obs.speed;

    if (checkCollision(player, obs)) {
      obstacles.splice(i, 1);

      handlePlayerHit();

      continue;
    }

    if (obs.y > canvas.height) obstacles.splice(i, 1);
  }

  // 아이템 생성 및 충돌

  itemSpawnTimer++;

  if (itemSpawnTimer > 180) {
    itemSpawnTimer = 0;

    let pool = [];

    if (stage === 1) pool = ["HEART", "SHIELD", "SHOES", "CLOCK"];
    else if (stage === 2)
      pool = ["HEART", "SHIELD", "SHOES", "CLOCK", "MUSHROOM"];
    else pool = ["SHOES", "CLOCK", "MUSHROOM", "CONFUSE", "POISON"];

    let type = pool[Math.floor(Math.random() * pool.length)];

    items.push({
      x: Math.random() * (canvas.width - 22),

      y: -22,

      width: 22,

      height: 22,

      type: type,

      speed: 2.0,
    });
  }

  for (let i = items.length - 1; i >= 0; i--) {
    let it = items[i];

    it.y += it.speed;

    if (checkCollision(player, it)) {
      applyItemEffect(it.type);

      itemsCollected++;

      score += 50;

      items.splice(i, 1);

      updateHUD();

      continue;
    }

    if (it.y > canvas.height) items.splice(i, 1);
  }

  // Stage 3 전용 수정된 바닥 가시 패턴 (1회만 찌르고 즉시 내려감)

  if (stage === 3) {
    spikes.cooldownTimer++;

    // 1. 가시 주기 시작 (약 4.5초 마다 실행)

    if (!spikes.warning && !spikes.active && spikes.cooldownTimer > 270) {
      spikes.warning = true;

      spikes.warningTimer = 75; // 약 1.25초 동안 빨간색 경고

      spikes.cooldownTimer = 0;
    }

    // 2. 경고 타이머 진행

    if (spikes.warning) {
      spikes.warningTimer--;

      if (spikes.warningTimer <= 0) {
        spikes.warning = false;

        spikes.active = true;

        spikes.activeTimer = 15; // 약 0.25초간 가시가 솟아올랐다 내려감
      }
    }

    // 3. 가시 솟아오름 (순간 공격)

    if (spikes.active) {
      spikes.activeTimer--;

      // 가시가 올라온 순간 플레이어가 바닥에 서있다면 피격

      if (player.y >= groundLevel) {
        handlePlayerHit();
      }

      if (spikes.activeTimer <= 0) {
        spikes.active = false; // 즉시 회수
      }
    }
  }
}

function applyItemEffect(type) {
  switch (type) {
    case "HEART":
      lives++;

      playSound("item");

      break;

    case "SHIELD":
      player.shield = true;

      playSound("item");

      break;

    case "SHOES":
      player.speedBuffTimer = 280;

      playSound("item");

      break;

    case "CLOCK":
      obstacles.forEach((o) => (o.speed = Math.max(1.8, o.speed * 0.5)));

      playSound("item");

      break;

    case "MUSHROOM":
      player.speedBuffTimer = -220;

      playSound("bad");

      break;

    case "CONFUSE":
      player.confusedTimer = 200;

      playSound("bad");

      break;

    case "POISON":
      lives -= 2;

      playSound("bad");

      if (lives <= 0) triggerGameOver();

      break;
  }
}

function handlePlayerHit() {
  if (player.shield) {
    player.shield = false;

    playSound("item");

    return;
  }

  lives--;

  playSound("hit");

  updateHUD();

  if (lives <= 0) {
    triggerGameOver();
  }
}

function checkCollision(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function triggerGameOver() {
  gameState = "GAMEOVER";

  stopBGM();

  clearInterval(timerInterval);

  if (score > highScore) {
    highScore = score;

    localStorage.setItem("sube_highscore", highScore);
  }

  document.getElementById("go-score").innerText = score.toLocaleString();

  document.getElementById("go-highscore").innerText =
    Number(highScore).toLocaleString();

  document.getElementById("go-stage").innerText = stage;

  document.getElementById("go-items").innerText = itemsCollected;

  let min = Math.floor(totalSurvivalSeconds / 60)

    .toString()

    .padStart(2, "0");

  let sec = (totalSurvivalSeconds % 60).toString().padStart(2, "0");

  document.getElementById("go-time").innerText = `${min}:${sec}`;

  showScreen("gameover-screen");
}

/* ==========================================================================

   5. 단정한 캔버스 렌더링 (Draw)

   ========================================================================== */

function draw() {
  // 배경 (단정한 어두운 톤)

  ctx.fillStyle = "#181a24";

  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 바닥선

  ctx.strokeStyle = "#4e556b";

  ctx.lineWidth = 2;

  ctx.beginPath();

  ctx.moveTo(0, 520);

  ctx.lineTo(canvas.width, 520);

  ctx.stroke();

  // Stage 3 가시 시스템 (경고 후 1회 순간 찌르기)

  if (stage === 3) {
    if (spikes.warning) {
      // 깔끔한 바닥 깜빡임 경고

      if (Math.floor(Date.now() / 150) % 2 === 0) {
        ctx.fillStyle = "rgba(217, 83, 79, 0.3)";

        ctx.fillRect(0, 488, canvas.width, 32);

        ctx.fillStyle = "#d9534f";

        ctx.font = "bold 12px sans-serif";

        ctx.fillText("⚠️ 가시 경고! (점프하세요!) ⚠️", 115, 508);
      }
    } else if (spikes.active) {
      // 순간적으로 찌르는 가시

      ctx.fillStyle = "#d9534f";

      for (let x = 0; x < canvas.width; x += 16) {
        ctx.beginPath();

        ctx.moveTo(x, 520);

        ctx.lineTo(x + 8, 488);

        ctx.lineTo(x + 16, 520);

        ctx.fill();
      }
    }
  }

  // 플레이어

  ctx.save();

  ctx.translate(player.x, player.y);

  // 보호막

  if (player.shield) {
    ctx.strokeStyle = "#5bc0de";

    ctx.lineWidth = 2;

    ctx.beginPath();

    ctx.arc(13, 16, 20, 0, Math.PI * 2);

    ctx.stroke();
  }

  // 캐릭터 (스틱맨)

  ctx.strokeStyle = player.confusedTimer > 0 ? "#d9534f" : "#ffffff";

  ctx.lineWidth = 2;

  // 머리

  ctx.beginPath();

  ctx.arc(13, 7, 6, 0, Math.PI * 2);

  ctx.stroke();

  // 몸통

  ctx.beginPath();

  ctx.moveTo(13, 13);

  ctx.lineTo(13, 23);

  ctx.stroke();

  // 팔 & 다리

  ctx.beginPath();

  ctx.moveTo(7, 17);

  ctx.lineTo(19, 17);

  ctx.stroke();

  ctx.beginPath();

  ctx.moveTo(13, 23);

  ctx.lineTo(7, 32);

  ctx.stroke();

  ctx.beginPath();

  ctx.moveTo(13, 23);

  ctx.lineTo(19, 32);

  ctx.stroke();

  ctx.restore();

  // 장애물 (💩 똥현이) - 회전 없이 깔끔하고 매끄럽게 표시

  ctx.font = "24px sans-serif";

  ctx.textAlign = "left";

  ctx.textBaseline = "top";

  obstacles.forEach((obs) => {
    ctx.fillText("💩", obs.x, obs.y);
  });

  // 아이템

  items.forEach((it) => {
    let icon = "🎁";

    if (it.type === "HEART") icon = "❤️";
    else if (it.type === "SHIELD") icon = "🛡️";
    else if (it.type === "SHOES") icon = "👟";
    else if (it.type === "CLOCK") icon = "🕒";
    else if (it.type === "MUSHROOM") icon = "🍄";
    else if (it.type === "CONFUSE") icon = "🔄";
    else if (it.type === "POISON") icon = "☠️";

    ctx.font = "18px sans-serif";

    ctx.fillText(icon, it.x, it.y);
  });
}

function gameLoop() {
  update();

  draw();

  requestAnimationFrame(gameLoop);
}

showScreen("main-menu");

requestAnimationFrame(gameLoop);

class Rect {
  constructor(x, y, width, height) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }
}

//AABB 알고리즘
function AABB(rectA = new Rect(), rectB = new Rect()) {
  if (
    rectA.x < rectB.x + rectB.width &&
    rectA.x + rectA.width > rectB.x &&
    rectA.y < rectB.y + rectB.height &&
    rectA.y + rectA.height > rectB.y
  ) {
    return true;
  } else {
    return false;
  }
}

const obstacles = [];

function spawnUPObs() {
  const obstacle = new Rect(Math.random() * (canvas.width - 30), 0, 30, 30);
  obstacle.speed = 2 * Math.random() + 3;

  obstacles.push(obstacle); //
}

function DownObs(player) {
  for (let i = 0; i < obstacles.length; i++) {
    let obs = obstacles[i];

    obs.y += obs.speed;

    ctx.fillStyle = "Green";
    ctx.fillRect(obs.x, obs.y, obs.width, obs.height);

    if (player && AABB(player, obs)) {
      if (!player.fevertime) {
        player.hp--;
      }
      if (player.hp <= 0) {
        cancelAnimationFrame;
      }
    }

    if (obs.y > canvas.height) {
      obstacles.splice(i, 1);
      i--;
    }
  }
}

const keys = {
  left: false,
  right: false,
  jump: false,
};

window.addEventListener("keydown", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") {
    keys.left = true;
  }
  if (e.code === "ArrowRight" || e.code === "KeyD") {
    keys.right = true;
  }
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    keys.jump = true;
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") {
    keys.left = false;
  }
  if (e.code === "ArrowRight" || e.code === "KeyD") {
    keys.right = false;
  }
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    keys.jump = false;
  }
});

const player = {
  x: 350,
  y: 350,
  width: 30,
  height: 30,
  hp: 3,
  fevertime: false,
  vx: 0,
  vy: 0,
  speed: 5,
  jumpPower: -12,
  gravity: 0.6,
  isGrounded: true,
};

function updatePlayer() {
  if (keys.left) {
    player.x -= player.speed;
  }
  if (keys.right) {
    player.x += player.speed;
  }

  if (player.x < 0) {
    player.x = 0;
  }
  if (player.x + player.width > canvas.width) {
    player.x = canvas.width - player.width;
  }

  if (keys.jump && player.isGrounded) {
    player.vy = player.jumpPower;
    player.isGrounded = false;
  }

  player.vy += player.gravity;
  player.y += player.vy;

  const groundY = 350;
  if (player.y >= groundY) {
    player.y = groundY;
    player.vy = 0;
    player.isGrounded = true;
  }
}

function drawPlayer() {
  ctx.fillStyle = "Blue";
  ctx.fillRect(player.x, player.y, player.width, player.height);
}

<div class="game-over-overlay">
  <div class="game-over-card">
    <h1 class="title">GAME OVER</h1>
    <div class="character-img">💩😵</div>
    <div class="score-board">
      <p>
        Score: <span id="current-score">0</span>점
      </p>
      <p class="best">
        Best: <span id="best-score">0</span>점
      </p>
    </div>
    <div class="btn-group">
      <button class="btn-restart">다시 하기</button>
      <button class="btn-home">메인 화면</button>
    </div>
  </div>
</div>;
