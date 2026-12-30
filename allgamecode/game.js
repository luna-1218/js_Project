// ==========================================
// 1. 상태 변수 및 요소 획득
// ==========================================
const mainScreen = document.getElementById("main-screen");
const gameScreen = document.getElementById("game-screen");
const howToPlayModal = document.getElementById("how-to-play");
const settingsModal = document.getElementById("settings-menu");
const pauseModal = document.getElementById("pause-modal");
const stageClearModal = document.getElementById("stage-clear-modal");
const gameOverModal = document.getElementById("game-over-modal");

const player = document.getElementById("player");
const gameBoard = document.getElementById("game-board");
const scoreDisplay = document.getElementById("score");
const timerDisplay = document.getElementById("timer");
const lifeDisplay = document.getElementById("life");

let gameInterval = null;
let spawnInterval = null;
let timerInterval = null;
let survivalTimerInterval = null;

let isPaused = false;
let score = 0;
let timeLeft = 45;
let lives = 4;
let playerX = 180;
const playerSpeed = 15;

let currentStage = 1;
let itemsCollected = 0;
let totalSurvivalSeconds = 0;
let highScore = parseInt(localStorage.getItem("poop_high_score") || "0", 10);

const mainHighScoreEl = document.getElementById("main-high-score");
if (mainHighScoreEl) mainHighScoreEl.innerText = highScore;

let bgmOn = true;
let sfxOn = true;
let volume = 70;

const keys = {};

// ==========================================
// 2. 이벤트 리스너 설정
// ==========================================
document.getElementById("btn-start").addEventListener("click", startGame);
document
  .getElementById("btn-guide")
  .addEventListener("click", () => showModal(howToPlayModal));
document
  .getElementById("btn-settings")
  .addEventListener("click", () => showModal(settingsModal));

window.addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;
  keys[e.key] = true;

  if (e.key === "Escape" && gameScreen.style.display !== "none") {
    openInGameSettings();
  }
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
  keys[e.key] = false;
});

// ==========================================
// 3. 화면 및 모달 제어 함수 (이동 경로 명확화)
// ==========================================
function showModal(modal) {
  if (!modal) return;
  modal.classList.remove("hidden");
  modal.style.display = "block";
}

function hideModal(modal) {
  if (!modal) return;
  modal.classList.add("hidden");
  modal.style.display = "none";
}

// 게임 내부 ⚙️ 톱니바퀴 버튼 눌렀을 때 -> PAUSE 모달 열기
function openInGameSettings() {
  pauseGame();
  showModal(pauseModal);
}

// PAUSE 화면에서 ⚙ 설정 버튼 눌렀을 때 -> 설정 모달 열기
function openSettingsFromPause() {
  hideModal(pauseModal);
  showModal(settingsModal);
}

// [🏠 메인 화면] 버튼 클릭 전용 -> 무조건 메인 화면으로 이동
function backToMain() {
  // 모든 모달 닫기
  hideModal(howToPlayModal);
  hideModal(settingsModal);
  hideModal(pauseModal);
  hideModal(stageClearModal);
  hideModal(gameOverModal);

  // 게임 정지 및 게임 화면 숨기기
  pauseGame();
  clearInterval(survivalTimerInterval);

  gameScreen.style.display = "none";
  mainScreen.style.display = "block";
}

// 설정 화면의 [저장 / 뒤로가기] 버튼 전용 -> PAUSE 화면으로 이동
function backFromSettings() {
  hideModal(settingsModal);

  // 게임 플레이 화면이 활성화된 상태라면 PAUSE 화면으로 돌아감
  if (gameScreen.style.display !== "none") {
    showModal(pauseModal);
  } else {
    // 메인 화면에서 설정을 열었던 경우 메인 화면 유지
    mainScreen.style.display = "block";
  }
}

// ==========================================
// 4. 게임 시작 및 정지/재시작 루프
// ==========================================
function startGame() {
  mainScreen.style.display = "none";
  hideModal(howToPlayModal);
  hideModal(settingsModal);
  hideModal(pauseModal);
  hideModal(gameOverModal);
  hideModal(stageClearModal);
  gameScreen.style.display = "block";

  currentStage = 1;
  score = 0;
  itemsCollected = 0;
  totalSurvivalSeconds = 0;

  clearInterval(survivalTimerInterval);
  survivalTimerInterval = setInterval(() => {
    if (!isPaused && gameScreen.style.display !== "none") {
      totalSurvivalSeconds++;
    }
  }, 1000);

  resetStageState();
  startLoop();
}

function resetStageState() {
  timeLeft = 45;
  lives = 4;
  scoreDisplay.innerText = score;
  timerDisplay.innerText = `TIME : ${timeLeft}`;

  const stageEl = document.getElementById("stage");
  if (stageEl) stageEl.innerText = `STAGE ${currentStage}`;

  updateLifeDisplay();

  const oldPoops = document.querySelectorAll(".poop");
  oldPoops.forEach((p) => p.remove());

  playerX = (gameBoard.clientWidth - 40) / 2;
  player.style.left = `${playerX}px`;
}

function startLoop() {
  isPaused = false;
  clearInterval(gameInterval);
  clearInterval(spawnInterval);
  clearInterval(timerInterval);

  const spawnSpeed = Math.max(150, 600 - (currentStage - 1) * 100);

  gameInterval = setInterval(updateGame, 1000 / 60);
  spawnInterval = setInterval(spawnPoop, spawnSpeed);
  timerInterval = setInterval(updateTimer, 1000);
}

function pauseGame() {
  isPaused = true;
  clearInterval(gameInterval);
  clearInterval(spawnInterval);
  clearInterval(timerInterval);
}

function resumeGame() {
  hideModal(pauseModal);
  hideModal(settingsModal);
  startLoop();
}

function restartGame() {
  hideModal(pauseModal);
  startGame();
}

// ==========================================
// 5. 프레임 업데이트 & 낙하 로직
// ==========================================
function updateGame() {
  if (isPaused) return;

  const boardWidth = gameBoard.clientWidth;
  if ((keys["a"] || keys["ArrowLeft"]) && playerX > 0) {
    playerX -= playerSpeed;
  }
  if ((keys["d"] || keys["ArrowRight"]) && playerX < boardWidth - 40) {
    playerX += playerSpeed;
  }
  player.style.left = `${playerX}px`;

  const poops = document.querySelectorAll(".poop");
  const playerRect = player.getBoundingClientRect();

  poops.forEach((poop) => {
    let top = parseFloat(poop.style.top) || 0;
    top += poop.speed;
    poop.style.top = `${top}px`;

    const poopRect = poop.getBoundingClientRect();

    if (
      poopRect.left < playerRect.right &&
      poopRect.right > playerRect.left &&
      poopRect.top < playerRect.bottom &&
      poopRect.bottom > playerRect.top
    ) {
      poop.remove();
      onHit();
    }

    if (top > gameBoard.clientHeight - 30) {
      poop.remove();
      score += 10;
      scoreDisplay.innerText = score;
    }
  });
}

function spawnPoop() {
  if (isPaused) return;

  const poop = document.createElement("div");
  poop.classList.add("poop");

  const randomX = Math.random() * (gameBoard.clientWidth - 30);
  poop.style.left = `${randomX}px`;
  poop.style.top = "0px";

  const speedBonus = (currentStage - 1) * 0.8;
  poop.speed = Math.random() * 3 + 4 + speedBonus;

  gameBoard.appendChild(poop);
}

// ==========================================
// 6. 타이머 & 연출 시퀀스
// ==========================================
function updateTimer() {
  if (isPaused) return;
  timeLeft--;
  timerDisplay.innerText = `TIME : ${timeLeft}`;

  if (timeLeft <= 0) {
    pauseGame();
    nextStageSequence();
  }
}

function nextStageSequence() {
  currentStage++;

  const stageClearTitle = document.getElementById("stage-clear-title");
  const stageClearLives = document.getElementById("stage-clear-lives");
  const countEl = document.getElementById("countdown-num");

  if (stageClearTitle)
    stageClearTitle.innerText = `⚠️ STAGE ${currentStage} ⚠️`;
  if (stageClearLives)
    stageClearLives.innerText = `생명 : ${"❤️".repeat(Math.max(0, lives))}`;

  let count = 3;
  if (countEl) countEl.innerText = count;

  showModal(stageClearModal);

  const countdownTimer = setInterval(() => {
    count--;
    if (count > 0) {
      if (countEl) countEl.innerText = count;
    } else {
      clearInterval(countdownTimer);
      hideModal(stageClearModal);
      resetStageState();
      startLoop();
    }
  }, 1000);
}

function onHit() {
  lives--;
  updateLifeDisplay();

  if (lives <= 0) {
    pauseGame();
    clearInterval(survivalTimerInterval);
    showGameOverModal();
  }
}

function showGameOverModal() {
  if (score > highScore) {
    highScore = score;
    localStorage.setItem("poop_high_score", highScore.toString());
    if (mainHighScoreEl) mainHighScoreEl.innerText = highScore;
  }

  const min = String(Math.floor(totalSurvivalSeconds / 60)).padStart(2, "0");
  const sec = String(totalSurvivalSeconds % 60).padStart(2, "0");

  document.getElementById("gov-score").innerText = score;
  document.getElementById("gov-high-score").innerText = highScore;
  document.getElementById("gov-stage").innerText = currentStage;
  document.getElementById("gov-items").innerText = `${itemsCollected}개`;
  document.getElementById("gov-survival-time").innerText = `${min}:${sec}`;

  showModal(gameOverModal);
}

function updateLifeDisplay() {
  lifeDisplay.innerText = "❤️".repeat(Math.max(0, lives));
}

// ==========================================
// 7. 설정 옵션 제어
// ==========================================
function toggleBGM() {
  bgmOn = !bgmOn;
  document.getElementById("btn-bgm").innerText = bgmOn ? "ON" : "OFF";
}

function toggleSFX() {
  sfxOn = !sfxOn;
  document.getElementById("btn-sfx").innerText = sfxOn ? "ON" : "OFF";
}

function updateVolume(val) {
  volume = val;
}
