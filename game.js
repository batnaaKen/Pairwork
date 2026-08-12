const state = {
  questions: [],
  role: null,
  index: 0,
  selectedChoice: null,
  history: [],
  locked: false
};

const startScreen = document.querySelector("#start-screen");
const gameScreen = document.querySelector("#game-screen");
const finishScreen = document.querySelector("#finish-screen");
const loadStatus = document.querySelector("#load-status");
const roleLabel = document.querySelector("#role-label");
const questionLabel = document.querySelector("#question-label");
const instruction = document.querySelector("#instruction");
const content = document.querySelector("#content");
const feedback = document.querySelector("#feedback");
const backButton = document.querySelector("#back-button");
const nextButton = document.querySelector("#next-button");
const restartButton = document.querySelector("#restart-button");

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];

    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += c;
      }
    } else {
      if (c === '"') {
        quoted = true;
      } else if (c === ",") {
        row.push(cell);
        cell = "";
      } else if (c === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else if (c !== "\r") {
        cell += c;
      }
    }
  }

  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }

  const headers = rows.shift().map(h => h.trim());
  return rows
    .filter(r => r.some(v => v !== ""))
    .map(r => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
}

async function loadQuestions() {
  try {
    const response = await fetch("data/questions.csv", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();

    const records = parseCSV(text);

    // 1行 = 1問。
    // responder: A または B
    // A_info / B_info: 相手に伝える情報
    // choice1 / choice2: 回答者に見せる2つの文章
    // answer: 1 または 2
    state.questions = records.map((r, i) => ({
      id: r.id || String(i + 1),
      responder: r.responder.toUpperCase(),
      A_info: r.A_info,
      B_info: r.B_info,
      choice1: r.choice1,
      choice2: r.choice2,
      answer: Number(r.answer)
    })).filter(q =>
      (q.responder === "A" || q.responder === "B") &&
      q.choice1 &&
      q.choice2 &&
      (q.answer === 1 || q.answer === 2)
    );

    if (!state.questions.length) {
      throw new Error("有効な問題がありません。CSVを確認してください。");
    }

    loadStatus.textContent = `${state.questions.length}問を読み込みました。`;
    document.querySelectorAll(".role-button").forEach(b => b.disabled = false);
  } catch (error) {
    console.error(error);
    loadStatus.textContent =
      "問題データを読み込めませんでした。Webサーバー上で開いているか、CSVを確認してください。";
    document.querySelectorAll(".role-button").forEach(b => b.disabled = true);
  }
}

function startGame(role) {
  state.role = role;
  state.index = 0;
  state.selectedChoice = null;
  state.history = [];
  state.locked = false;

  startScreen.classList.add("hidden");
  finishScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");

  renderQuestion();
}

function currentQuestion() {
  return state.questions[state.index];
}

function renderQuestion() {
  const q = currentQuestion();
  state.selectedChoice = null;
  state.locked = false;

  roleLabel.textContent = `Person ${state.role}`;
  questionLabel.textContent = `Question ${state.index + 1} / ${state.questions.length}`;
  feedback.classList.add("hidden");
  feedback.textContent = "";

  const isResponder = q.responder === state.role;

  content.innerHTML = "";

  if (isResponder) {
    instruction.textContent = "相手から聞いた情報をもとに、正しい文章を1つ選んでください。";

    [q.choice1, q.choice2].forEach((text, idx) => {
      const button = document.createElement("button");
      button.className = "choice-button";
      button.type = "button";
      button.textContent = text;
      button.dataset.choice = String(idx + 1);
      button.addEventListener("click", () => selectChoice(idx + 1));
      content.appendChild(button);
    });
  } else {
    instruction.textContent = "この文章を相手に伝えてください。";
    const card = document.createElement("div");
    card.className = "info-card";
    card.textContent = state.role === "A" ? q.A_info : q.B_info;
    content.appendChild(card);
  }

  nextButton.textContent = isResponder ? "次へ" : "次へ";
  backButton.disabled = state.index === 0;
}

function selectChoice(choiceNumber) {
  if (state.locked) return;

  state.selectedChoice = choiceNumber;
  document.querySelectorAll(".choice-button").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.choice === String(choiceNumber)
    );
  });
}

function goBack() {
  if (state.locked) return;
  if (state.index <= 0) return;

  state.index--;
  renderQuestion();
}

function goNext() {
  if (state.locked) return;

  const q = currentQuestion();
  const isResponder = q.responder === state.role;

  // 情報を持っている側は選択不要。
  if (!isResponder) {
    advance();
    return;
  }

  // 回答者は必ず1つ選んでから確定。
  if (state.selectedChoice === null) {
    feedback.textContent = "文章を1つ選んでください。";
    feedback.classList.remove("hidden");
    return;
  }

  if (state.selectedChoice === q.answer) {
    advance();
  } else {
    // 不正解なら、その問題をやり直す。
    state.locked = true;
    feedback.textContent = "もう一度考えてみましょう。";
    feedback.classList.remove("hidden");

    setTimeout(() => {
      state.locked = false;
      renderQuestion();
    }, 700);
  }
}

function advance() {
  state.history.push(state.index);
  if (state.index >= state.questions.length - 1) {
    gameScreen.classList.add("hidden");
    finishScreen.classList.remove("hidden");
    return;
  }

  state.index++;
  renderQuestion();
}

function restart() {
  state.role = null;
  state.index = 0;
  state.selectedChoice = null;
  state.history = [];
  state.locked = false;

  finishScreen.classList.add("hidden");
  startScreen.classList.remove("hidden");
}

document.querySelectorAll(".role-button").forEach(button => {
  button.disabled = true;
  button.addEventListener("click", () => startGame(button.dataset.role));
});

backButton.addEventListener("click", goBack);
nextButton.addEventListener("click", goNext);
restartButton.addEventListener("click", restart);

loadQuestions();
