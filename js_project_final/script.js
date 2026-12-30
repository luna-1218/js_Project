/* ==========================================================================
   1. 오디오 & 캔버스 & 리소스 설정
   ========================================================================== */
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

let settings = { bgm: true, sfx: true, volume: 0.7 };
let highScore = localStorage.getItem("sube_highscore") || 0;
document.getElementById("main-highscore").innerText = Number(highScore).toLocaleString();

let selectedFaceKey = "face1";
const faceImages = {
    face1: new Image(),
    face2: new Image(),
    face3: new Image()
};

faceImages.face1.src = "face1.png";
faceImages.face2.src = "face2.png";
faceImages.face3.src = "face3.png";

function selectFace(key, btnEl) {
    selectedFaceKey = key;
    document.querySelectorAll(".face-btn").forEach(btn => btn.classList.remove("active"));
    btnEl.classList.add("active");

    const leftImg = document.getElementById("title-face-left");
    const rightImg = document.getElementById("title-face-right");
    const leftEmoji = document.getElementById("emoji-left");
    const rightEmoji = document.getElementById("emoji-right");

    leftImg.src = `${key}.png`;
    rightImg.src = `${key}.png`;
    leftImg.style.display = "inline";
    rightImg.style.display = "inline";
    leftEmoji.style.display = "none";
    rightEmoji.style.display = "none";
}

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
            osc.frequency.exponentialRampToValueAtTime(380, audioCtx.currentTime + 0.1);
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
            osc.frequency.linearRampToValueAtTime(40, audioCtx.currentTime + 0.18);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.18);
        } else if (type === "bad") {
            osc.type = "square";
            osc.frequency.setValueAtTime(200, audioCtx.currentTime);
            osc.frequency.setValueAtTime(100, audioCtx.currentTime + 0.1);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.2);
        }
    } catch (e) { }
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
            osc.frequency.setValueAtTime(notes[step % notes.length], audioCtx.currentTime);
            gain.gain.setValueAtTime(settings.volume * 0.025, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.18);
            step++;
        } catch (e) { }
    }, 250);
}

function stopBGM() {
    if (bgmInterval) {
        clearInterval(bgmInterval);
        bgmInterval = null;
    }
}

/* ==========================================================================
   2. 게임 상태 & 타이머 중첩 방지 변수
   ========================================================================== */
let gameState = "MENU";
let gameMode = "STAGE";
let stage = 1;
let score = 0;
let lives = 4;
let stageTimeLeft = 45;
let totalSurvivalSeconds = 0;
let itemsCollected = 0;

let timerInterval = null;
let cdInterval = null; // 카운트다운 타이머 중첩 방지 변수
let animFrameCounter = 0;

let itemNotices = []; // 아이템 알림 메시지 배열

const player = {
    x: 300,
    y: 630,
    width: 34,
    height: 42,
    vx: 0,
    vy: 0,
    speed: 3.5,
    isGrounded: false,
    jumpPower: 11.5,
    shield: false,
    speedBuffTimer: 0,
    confusedTimer: 0,
    invincibleTimer: 0, // [추가] 피격 후 깜박이는 무적 시간 타이머 (프레임 단위)
    facing: "right",
    reset: function () {
        this.x = 300;
        this.y = 630;
        this.vx = 0;
        this.vy = 0;
        this.speed = 3.5;
        this.isGrounded = true;
        this.shield = false;
        this.speedBuffTimer = 0;
        this.confusedTimer = 0;
        this.invincibleTimer = 0; // [추가] 초기화
        this.facing = "right";
    }
};

const keys = { left: false, right: false, up: false };
let obstacles = [];
let items = [];

// 무한모드 & Stage 3 구간 가시 구조체
let spikes = {
    active: false,
    warning: false,
    warningTimer: 0,
    activeTimer: 0,
    cooldownTimer: 0,
    x: 0,
    width: canvas.width,
    hitDone: false // 1회 패턴 중복 데미지 방지 플래그
};

let spawnTimer = 0;
let itemSpawnTimer = 0;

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
    if (e.key === "Escape" && (gameState === "PLAYING" || gameState === "PAUSED")) {
        if (gameState === "PLAYING") pauseGame();
        else resumeGame();
    }
    if (gameState !== "PLAYING") return;

    if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft") keys.left = true;
    if (e.key === "d" || e.key === "D" || e.key === "ArrowRight") keys.right = true;
    if ((e.key === "w" || e.key === "W" || e.key === "ArrowUp") && player.isGrounded) {
        player.vy = -player.jumpPower;
        player.isGrounded = false;
        playSound("jump");
    }
});

window.addEventListener("keyup", (e) => {
    if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft") keys.left = false;
    if (e.key === "d" || e.key === "D" || e.key === "ArrowRight") keys.right = false;
});

function showScreen(screenId) {
    document.querySelectorAll(".overlay-screen").forEach((s) => s.classList.add("hidden"));
    if (screenId) document.getElementById(screenId).classList.remove("hidden");
}

function updateVolume(val) { settings.volume = val / 100; }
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

function saveSettings() { showScreen(gameState === "PAUSED" ? "pause-screen" : "main-menu"); }

function goToMain() {
    gameState = "MENU";
    clearInterval(timerInterval);
    clearInterval(cdInterval);
    stopBGM();
    document.getElementById("hud").classList.add("hidden");
    document.getElementById("touch-controls").classList.add("hidden");
    showScreen("main-menu");
}

/* ==========================================================================
   3. 게임 루프 & 카운트다운 중첩 버그 수정
   ========================================================================== */
function startGame(mode = "STAGE") {
    // 모든 기존 타이머 정지 (타이머 중첩 방지)
    clearInterval(timerInterval);
    clearInterval(cdInterval);

    gameMode = mode;
    score = 0;
    stage = 1;
    totalSurvivalSeconds = 0;
    itemsCollected = 0;
    itemNotices = [];
    player.reset();

    document.getElementById("hud").classList.remove("hidden");
    if ("ontouchstart" in window) {
        document.getElementById("touch-controls").classList.remove("hidden");
    }

    if (gameMode === "INFINITE") {
        startInfiniteMode();
    } else {
        startStage(1);
    }
}

function restartGame() {
    startGame(gameMode);
}

function startInfiniteMode() {
    stage = 1;
    lives = 3;
    stageTimeLeft = 999;
    obstacles = [];
    items = [];
    spikes = { active: false, warning: false, warningTimer: 0, activeTimer: 0, cooldownTimer: 0, x: 0, width: 140, hitDone: false };
    player.reset();
    updateHUD();

    document.getElementById("hud-mode-label").innerText = "INF";
    document.getElementById("hud-stage").innerText = "∞";

    gameState = "STAGE_TRANSITION";
    showScreen("stage-screen");

    document.getElementById("stage-title").innerText = `무한 모드   `;
    document.getElementById("stage-lives").innerText = "❤️".repeat(lives);
    document.getElementById("stage-desc").innerText = "오래 생존하여 최고 기록을 세워보세요";

    let count = 3;
    document.getElementById("stage-countdown").innerText = count;

    clearInterval(cdInterval);
    cdInterval = setInterval(() => {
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

function startStage(stageNum) {
    stage = stageNum;
    obstacles = [];
    items = [];
    spikes = { active: false, warning: false, warningTimer: 0, activeTimer: 0, cooldownTimer: 0, x: 0, width: 140, hitDone: false };
    player.reset();

    document.getElementById("hud-mode-label").innerText = "ST";
    document.getElementById("hud-stage").innerText = stage;

    if (stage === 1) { lives = 4; stageTimeLeft = 30; }
    else if (stage === 2) { lives = 3; stageTimeLeft = 45; }
    else if (stage === 3) { lives = 2; stageTimeLeft = 60; }

    updateHUD();
    gameState = "STAGE_TRANSITION";
    showScreen("stage-screen");

    document.getElementById("stage-title").innerText = `⚠ STAGE ${stage} ⚠`;
    document.getElementById("stage-lives").innerText = "❤️".repeat(lives);

    let desc = "";
    if (stage === 1) desc = "똥현이가 천천히 떨어집니다.";
    else if (stage === 2) desc = "디버프 아이템이 등장합니다.";
    else if (stage === 3) desc = "바닥에서 가시가 등장합니다.";
    document.getElementById("stage-desc").innerText = desc;

    let count = 3;
    document.getElementById("stage-countdown").innerText = count;

    clearInterval(cdInterval);
    cdInterval = setInterval(() => {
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

function saveHighScore() {
    if (score > Number(highScore)) {
        highScore = score;

        localStorage.setItem("sube_highscore", highScore);

        document.getElementById("main-highscore").innerText =
            Number(highScore).toLocaleString();
    }
}

function triggerStageClear() {
    if (gameState === "CLEAR") return;

    gameState = "CLEAR";

    stopBGM();
    clearInterval(timerInterval);
    clearInterval(cdInterval);

    // 최고 점수 저장
    saveHighScore();

    // 클리어 통계 표시
    document.getElementById("clear-score").innerText =
        score.toLocaleString();

    document.getElementById("clear-items").innerText =
        itemsCollected + "개";

    const min = Math.floor(totalSurvivalSeconds / 60)
        .toString().padStart(2, "0");

    const sec = (totalSurvivalSeconds % 60)
        .toString().padStart(2, "0");

    document.getElementById("clear-time").innerText =
        `${min}:${sec}`;

    // 클리어 화면 표시
    showScreen("clear-screen");
}

function startTimer() {
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        if (gameState !== "PLAYING") return;
        totalSurvivalSeconds++;
        score += 10;

        if (gameMode === "STAGE") {
            stageTimeLeft--;

            if (stageTimeLeft <= 0) {
                score += 500;

                if (stage < 3) {
                    startStage(stage + 1);
                } else {
                    // 마지막 스테이지 종료
                    triggerStageClear();
                    return;
                }
            }
        }
        updateHUD();
    }, 1000);
}

function updateHUD() {
    document.getElementById("hud-lives").innerText =
        "❤️".repeat(Math.max(0, lives));

    // 무한 모드에서만 ∞ 표시
    // 스테이지 모드는 1~3라운드 모두 실제 남은 시간 표시
    document.getElementById("hud-timer").innerText =
        gameMode === "INFINITE" ? "∞" : stageTimeLeft;

    document.getElementById("hud-score").innerText =
        score.toLocaleString();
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
   4. 물리 연산 (일부 구간 가시 & 중복 방지 판정)
   ========================================================================== */
function update() {
    if (gameState !== "PLAYING") return;
    animFrameCounter++;

    let moveDir = 0;
    if (keys.left) moveDir -= 1;
    if (keys.right) moveDir += 1;
    if (player.confusedTimer > 0) moveDir *= -1;

    if (moveDir < 0) player.facing = "left";
    else if (moveDir > 0) player.facing = "right";

    let currentSpeed = player.speed;
    if (player.speedBuffTimer > 0) currentSpeed *= 1.35;
    else if (player.speedBuffTimer < 0) currentSpeed *= 0.65;

    player.vx = moveDir * currentSpeed;
    player.x += player.vx;

    if (player.x < 0) player.x = 0;
    if (player.x + player.width > canvas.width) player.x = canvas.width - player.width;

    player.vy += 0.55;
    player.y += player.vy;

    const groundLevel = 630;
    if (player.y >= groundLevel) {
        player.y = groundLevel;
        player.vy = 0;
        player.isGrounded = true;
    }

    if (player.speedBuffTimer !== 0) {
        player.speedBuffTimer += (player.speedBuffTimer > 0 ? -1 : 1);
    }
    if (player.confusedTimer > 0) player.confusedTimer--;
    
    // [추가] 무적 타이머 차감
    if (player.invincibleTimer > 0) player.invincibleTimer--;

    // 똥현이 장애물 생성
    spawnTimer++;
    let spawnRate = (gameMode === "INFINITE") ? 20 : (stage === 1 ? 30 : stage === 2 ? 24 : 18);

    if (spawnTimer > spawnRate) {
        spawnTimer = 0;
        let speedMin, speedMax;
        if (gameMode === "INFINITE") {
            speedMin = 9.0; speedMax = 12.0;
        } else if (stage === 1) {
            speedMin = 5.0; speedMax = 7.0;
        } else if (stage === 2) {
            speedMin = 7.0; speedMax = 10.0;
        } else {
            speedMin = 10.0; speedMax = 15.0;
        }

        obstacles.push({
            x: Math.random() * (canvas.width - 44),
            y: -44,
            width: 44,
            height: 44,
            speed: speedMin + Math.random() * (speedMax - speedMin)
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

    // 아이템 생성 및 알림 연출 처리
    itemSpawnTimer++;
    if (itemSpawnTimer > 170) {
        itemSpawnTimer = 0;
        let pool = [];
        if (gameMode === "INFINITE" || stage === 3) {   
            pool = ["HEART", "SHIELD", "SHOES", "CLOCK", "MUSHROOM", "CONFUSE", "POISON"];
        } else if (stage === 1) {
            pool = ["HEART", "SHIELD", "SHOES", "CLOCK"];
        } else {
            pool = ["HEART", "SHIELD", "SHOES", "CLOCK", "MUSHROOM", "CONFUSE"];
        }

        let type = pool[Math.floor(Math.random() * pool.length)];
        items.push({
            x: Math.random() * (canvas.width - 26),
            y: -26,
            width: 26,
            height: 26,
            type: type,
            speed: 1.8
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

    // 알림 메시지 애니메이션 위치 업데이트
    for (let i = itemNotices.length - 1; i >= 0; i--) {
        let n = itemNotices[i];
        n.y -= 0.8;
        n.alpha -= 0.02;
        if (n.alpha <= 0) itemNotices.splice(i, 1);
    }

    // 가시 등장 및 엄격한 1회성 피격 판정
    if (stage === 3 || gameMode === "INFINITE") {
        spikes.cooldownTimer++;
        if (!spikes.warning && !spikes.active && spikes.cooldownTimer > 250) {
            spikes.warning = true;
            spikes.warningTimer = 75;
            spikes.cooldownTimer = 0;
            spikes.hitDone = false; // 신규 가시 패턴 시작 시 초기화

            // 화면 전체 가시 설정
            spikes.width = canvas.width;
            spikes.x = 0;
        }

        if (spikes.warning) {
            spikes.warningTimer--;
            if (spikes.warningTimer <= 0) {
                spikes.warning = false;
                spikes.active = true;
                spikes.activeTimer = 18;
            }
        }

        if (spikes.active) {
            spikes.activeTimer--;

            // [판정 1] 플레이어가 바닥에 서 있고
            // [판정 2] 플레이어 X축 범위가 가시 구역 내부이며
            // [판정 3] 이번 가시 패턴에서 아직 피해를 입지 않은 경우
            let pRight = player.x + player.width;
            let sRight = spikes.x + spikes.width;
            let isPlayerOnSpikeZone = (pRight > spikes.x && player.x < sRight);

            if (player.y >= groundLevel && isPlayerOnSpikeZone && !spikes.hitDone) {
                spikes.hitDone = true; // 패턴당 최대 1회 피해 방지
                handlePlayerHit();
            }

            if (spikes.activeTimer <= 0) {
                spikes.active = false;
            }
        }
    }
}

function addNotice(text, color = "#2ed573") {
    itemNotices.push({
        text: text,
        x: player.x + player.width / 2,
        y: player.y - 10,
        alpha: 1.0,
        color: color
    });
}

function applyItemEffect(type) {
    switch (type) {
        case "HEART":
            lives++;
            playSound("item");
            addNotice("+1 생명", "#ff4757");
            break;
        case "SHIELD":
            player.shield = true;
            playSound("item");
            addNotice("보호막 생성", "#5bc0de");
            break;
        case "SHOES":
            player.speedBuffTimer = 280;
            playSound("item");
            addNotice("이동속도 증가", "#eccc68");
            break;
        case "CLOCK":
            obstacles.forEach((o) => (o.speed = Math.max(1.2, o.speed * 0.5)));
            playSound("item");
            addNotice("낙하 속도 감속", "#70a1ff");
            break;
        case "MUSHROOM":
            player.speedBuffTimer = -220;
            playSound("bad");
            addNotice("이동속도 감소", "#ff6b81");
            break;
        case "CONFUSE":
            player.confusedTimer = 200;
            playSound("bad");
            addNotice("방향 전환", "#a29bfe");
            break;
        case "POISON":
            lives -= 2;
            playSound("bad");
            addNotice("-2 생명", "#ff4757");
            if (lives <= 0) triggerGameOver();
            break;
    }
}

function handlePlayerHit() {
    // [수정] 무적 상태이거나 보호막 보유 시 차단
    if (player.invincibleTimer > 0) return;

    if (player.shield) {
        player.shield = false;
        playSound("item");
        addNotice("보호막으로 방어했습니다", "#5bc0de");
        player.invincibleTimer = 30; // 보호막 파괴 후 짧은 무적 시간 부여 (0.5초)
        return;
    }

    lives--;
    player.invincibleTimer = 60; // [추가] 피격 시 약 1초(60프레임) 동안 무적 및 깜박임 타이머 설정
    playSound("hit");
    updateHUD();
    if (lives <= 0) triggerGameOver();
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
    clearInterval(cdInterval);

    if (score > highScore) {
        highScore = score;
        localStorage.setItem("sube_highscore", highScore);
    }

    document.getElementById("go-score").innerText = score.toLocaleString();
    document.getElementById("go-highscore").innerText = Number(highScore).toLocaleString();
    document.getElementById("go-stage").innerText = (gameMode === "INFINITE") ? "무한" : stage;
    document.getElementById("go-items").innerText = itemsCollected;

    let min = Math.floor(totalSurvivalSeconds / 60).toString().padStart(2, "0");
    let sec = (totalSurvivalSeconds % 60).toString().padStart(2, "0");
    document.getElementById("go-time").innerText = `${min}:${sec}`;

    showScreen("gameover-screen");
}

/* ==========================================================================
   5. 캔버스 렌더링 (일부 구간 가시 & 알림 연출)
   ========================================================================== */
function draw() {
    ctx.fillStyle = "#141622";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#4e556b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 672);
    ctx.lineTo(canvas.width, 672);
    ctx.stroke();

    // 일부 구간 바닥 가시 렌더링
    if (stage === 3 || gameMode === "INFINITE") {
        if (spikes.warning) {
            if (Math.floor(Date.now() / 150) % 2 === 0) {
                ctx.fillStyle = "rgba(217, 83, 79, 0.4)";
                ctx.fillRect(spikes.x, 630, spikes.width, 42);
                ctx.fillStyle = "#ff4757";
                ctx.font = "bold 13px sans-serif";
                ctx.textAlign = "center";
                ctx.fillText("가시 경고", spikes.x + spikes.width / 2, 655);
            }
        } else if (spikes.active) {
            ctx.fillStyle = "#d9534f";
            for (let x = spikes.x; x < spikes.x + spikes.width; x += 20) {
                ctx.beginPath();
                ctx.moveTo(x, 672);
                ctx.lineTo(x + 10, 630);
                ctx.lineTo(x + 20, 672);
                ctx.fill();
            }
        }
    }

    // 캐릭터 렌더링
    ctx.save();

    // [추가] 피격 시 캐릭터 반투명 깜박임 연출
    if (player.invincibleTimer > 0 && Math.floor(player.invincibleTimer / 5) % 2 === 0) {
        ctx.globalAlpha = 0.35;
    }

    ctx.translate(player.x, player.y);

    if (player.shield) {
        ctx.strokeStyle = "#5bc0de";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(17, 21, 28, 0, Math.PI * 2);
        ctx.stroke();
    }

    let isMoving = player.vx !== 0;
    let bounce = (isMoving && player.isGrounded) ? Math.sin(animFrameCounter * 0.3) * 3 : 0;
    let mainColor = player.confusedTimer > 0 ? "#ff4757" : "#3b5998";

    // 후드티 몸통
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.roundRect(4, 16 + bounce, 26, 20, 6);
    ctx.fill();

    // 피부
    ctx.fillStyle = "#ffeaa7";
    ctx.beginPath();
    ctx.roundRect(6, 4 + bounce, 22, 16, 5);
    ctx.fill();

    // 눈동자
    ctx.fillStyle = "#2d3436";
    let eyeOffsetX = player.facing === "left" ? -2 : player.facing === "right" ? 2 : 0;

    if (!player.isGrounded) {
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("^ ^", 17 + eyeOffsetX, 15 + bounce);
    } else {
        ctx.fillRect(10 + eyeOffsetX, 9 + bounce, 3, 5);
        ctx.fillRect(20 + eyeOffsetX, 9 + bounce, 3, 5);
    }

    // 다리
    ctx.fillStyle = "#2d3436";
    if (!player.isGrounded) {
        ctx.fillRect(10, 36, 5, 6);
        ctx.fillRect(19, 36, 5, 6);
    } else if (isMoving) {
        let legStep = Math.sin(animFrameCounter * 0.3) * 4;
        ctx.fillRect(8, 36 + legStep, 6, 6);
        ctx.fillRect(20, 36 - legStep, 6, 6);
    } else {
        ctx.fillRect(8, 36, 6, 6);
        ctx.fillRect(20, 36, 6, 6);
    }

    // 팔
    ctx.fillStyle = mainColor;
    if (!player.isGrounded) {
        ctx.fillRect(0, 10 + bounce, 5, 12);
        ctx.fillRect(29, 10 + bounce, 5, 12);
    } else if (player.facing === "left" && isMoving) {
        ctx.fillRect(0, 18 + bounce, 5, 12);
    } else if (player.facing === "right" && isMoving) {
        ctx.fillRect(29, 18 + bounce, 5, 12);
    } else {
        ctx.fillRect(1, 18, 4, 10);
        ctx.fillRect(29, 18, 4, 10);
    }

    ctx.restore();

    // 장애물 (face1.png, face2.png, face3.png)
    const currentImg = faceImages[selectedFaceKey];
    obstacles.forEach((obs) => {
        if (currentImg && currentImg.complete && currentImg.naturalWidth !== 0) {
            ctx.drawImage(currentImg, obs.x, obs.y, obs.width, obs.height);
        } else {
            ctx.font = "28px sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.fillText("💩", obs.x, obs.y);
        }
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

        ctx.font = "22px sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(icon, it.x, it.y);
    });

    // 아이템 알림 메시지 상단 떠오름 렌더링
    itemNotices.forEach((n) => {
        ctx.save();
        ctx.globalAlpha = n.alpha;
        ctx.fillStyle = n.color;
        ctx.font = "bold 15px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(n.text, n.x, n.y);
        ctx.restore();
    });
}

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

showScreen("main-menu");
requestAnimationFrame(gameLoop);