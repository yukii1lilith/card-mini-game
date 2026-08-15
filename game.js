const TYPES = ["道义", "诡辩", "事理", "情感"];
const BEATS = { 道义: "诡辩", 诡辩: "事理", 事理: "情感", 情感: "道义" };
const MAX_PLAYER_HP = 150;
const BASIC_RATE = 0.70;
const GENERAL_RATE = 0.24;
const TACTIC_RATE = 0.06;
const BASE_CARD_DAMAGE = 3;

const CARD_IMAGES = {
  道义: "assets/cards/daoyi.png",
  诡辩: "assets/cards/guibian.png",
  事理: "assets/cards/shili.png",
  情感: "assets/cards/qinggan.png",
  貂蝉: "assets/cards/diaochan.png",
  马谡: "assets/cards/masu.png",
  孙尚香: "assets/cards/sunshangxiang.png",
  诸葛亮: "assets/cards/zhugeliang.png",
  空城计: "assets/cards/kongchengji.png",
  连环计: "assets/cards/lianhuanji.png"
};

const SPECIAL_DEFS = [
  { name: "貂蝉", subtype: "将牌", affinity: "情感", effectKey: "reduceDamage", effect: "对方攻击伤害减少5点，最少为0" },
  { name: "马谡", subtype: "将牌", affinity: "诡辩", effectKey: "cancelFirst", effect: "对方第一张基本牌无效" },
  { name: "孙尚香", subtype: "将牌", affinity: "情感", effectKey: "doubleCount", effect: "我方每张道义或诡辩牌视为两张" },
  { name: "诸葛亮", subtype: "将牌", affinity: "事理", effectKey: "tripleDamage", effect: "群攻暴击，我方伤害3倍" },
  { name: "空城计", subtype: "锦囊牌", affinity: null, effectKey: "zeroDamage", effect: "对方本轮伤害变为0" },
  { name: "连环计", subtype: "锦囊牌", affinity: null, effectKey: "doubleHarmony", effect: "我方连牌“呼应”加成效果2倍" }
];

const STAGES = [
  { name: "司马门客", hp: 80, maxPower: 3 },
  { name: "江东名士", hp: 110, maxPower: 4 },
  { name: "魏廷辩客", hp: 140, maxPower: 5 }
];

let state;
const $ = id => document.getElementById(id);
const makeId = () => crypto.randomUUID?.() || Math.random().toString(36).slice(2);

function normalCard() {
  const type = TYPES[Math.floor(Math.random() * TYPES.length)];
  return {
    id: makeId(),
    kind: "normal",
    name: type,
    type,
    power: BASE_CARD_DAMAGE,
    image: CARD_IMAGES[type]
  };
}

function specialCard(forcedName) {
  let definition;
  if (forcedName) {
    definition = SPECIAL_DEFS.find(item => item.name === forcedName);
  } else {
    const generals = SPECIAL_DEFS.filter(item => item.subtype === "将牌");
    const tactics = SPECIAL_DEFS.filter(item => item.subtype === "锦囊牌");
    const pool = Math.random() < GENERAL_RATE / (GENERAL_RATE + TACTIC_RATE) ? generals : tactics;
    definition = pool[Math.floor(Math.random() * pool.length)];
  }
  return {
    id: makeId(),
    kind: "special",
    ...definition,
    image: CARD_IMAGES[definition.name]
  };
}

function drawCard(powerMax = 3) {
  const roll = Math.random();
  if (roll < BASIC_RATE) return normalCard(powerMax);
  return specialCard();
}

function newBox(powerMax) {
  return Array.from({ length: 14 }, () => drawCard(powerMax));
}

function startGame(stage = 0, playerHp = MAX_PLAYER_HP) {
  const config = STAGES[stage] || STAGES.at(-1);
  state = {
    stage,
    playerHp,
    enemyHp: config.hp,
    enemyMaxHp: config.hp,
    boxes: Array.from({ length: 5 }, () => newBox(config.maxPower)),
    selected: [],
    special: null,
    enemyHand: [],
    enemySpecial: null,
    locked: false,
    round: 1
  };

  prepareEnemy();
  render();
  $("phaseLabel").textContent = "择策";
  setStatus("观察对方的已知牌，从下方选择你的论辩阵容。");
}

function prepareEnemy() {
  const maxPower = STAGES[state.stage].maxPower;
  state.enemyHand = [normalCard(maxPower), normalCard(maxPower), normalCard(maxPower)];
  state.enemySpecial = Math.random() < GENERAL_RATE + TACTIC_RATE ? specialCard() : null;
}

function isSpecialActive(special, basics) {
  if (!special) return false;
  if (special.subtype === "锦囊牌") return true;
  return basics.some(card => card.type === special.affinity);
}

function specialProgressText(special, basics) {
  if (!special) return "特殊牌未选择";
  if (special.subtype === "锦囊牌") return `${special.name}（生效）`;
  return isSpecialActive(special, basics)
    ? `${special.name}（已呼应）`
    : `${special.name}（需${special.affinity}牌）`;
}

function cardHTML(card, extra = "") {
  if (!card) return '<div class="empty-slot"></div>';
  if (card.hidden) return `<div class="card hidden-card ${extra}" aria-label="未揭晓的牌"></div>`;
  const kindClass = card.kind === "normal" ? "type-normal" : "type-special";
  return `<article class="card ${kindClass} ${extra}" data-id="${card.id}" title="${card.effect || card.type}">
    <img src="${card.image}" alt="${card.name}牌面">
  </article>`;
}

function formationHTML(basics, special, hideBasics = false, hideSpecial = false) {
  const basicHTML = Array.from({ length: 3 }, (_, index) => {
    if (hideBasics && index > 0) return cardHTML({ hidden: true });
    return cardHTML(basics[index]);
  }).join("");
  const specialHTML = hideSpecial && special ? cardHTML({ hidden: true }) : cardHTML(special);
  return `<div class="formation"><div class="combat-slots">${basicHTML}</div><div class="special-position"><span>将 / 囊</span><div>${specialHTML}</div></div></div>`;
}

function render() {
  const config = STAGES[state.stage];
  const chapter = ["一", "二", "三"][state.stage] || state.stage + 1;
  $("stageTitle").textContent = `第${chapter}回`;
  $("enemyName").textContent = config.name;
  $("enemyHpText").textContent = `${Math.max(0, state.enemyHp)} / ${state.enemyMaxHp}`;
  $("playerHpText").textContent = `${Math.max(0, state.playerHp)} / ${MAX_PLAYER_HP}`;
  $("enemyHpBar").style.width = `${Math.max(0, state.enemyHp / state.enemyMaxHp * 100)}%`;
  $("playerHpBar").style.width = `${Math.max(0, state.playerHp / MAX_PLAYER_HP * 100)}%`;
  $("selectionProgress").textContent = `基本牌 ${state.selected.length}/3 · ${specialProgressText(state.special, state.selected)}`;

  $("enemySlots").innerHTML = cardHTML(state.enemyHand[0]) + cardHTML({ hidden: true }) + cardHTML({ hidden: true });
  $("enemySpecialSlot").innerHTML = state.enemySpecial ? cardHTML({ hidden: true }) : cardHTML(null);
  $("playerSlots").innerHTML = Array.from({ length: 3 }, (_, index) => cardHTML(state.selected[index])).join("");
  $("playerSpecialSlot").innerHTML = cardHTML(state.special);

  $("blindBoxes").innerHTML = state.boxes.map((box, index) => {
    return `<div class="blind-column">${cardHTML(box[0], "box-card")}</div>`;
  }).join("");

  document.querySelectorAll(".box-card").forEach((element, index) => {
    element.onclick = () => takeCard(index);
  });
}

function takeCard(index) {
  if (state.locked) return;
  const card = state.boxes[index][0];

  if (card.kind === "normal" && state.selected.length >= 3) return;
  if (card.kind === "special" && state.special) {
    setStatus(`本轮已选择${state.special.name}，特殊牌不可更换。`);
    return;
  }

  state.boxes[index].shift();
  if (!state.boxes[index].length) {
    state.boxes[index] = newBox(STAGES[state.stage].maxPower);
  }

  if (card.kind === "special") {
    state.special = card;
    const condition = card.subtype === "锦囊牌"
      ? "锦囊无阵营限制。"
      : `至少选择一张${card.affinity}牌才能触发效果。`;
    setStatus(`已选择${card.name}。${condition}`);
  } else {
    state.selected.push(card);
    setStatus(state.selected.length === 3
      ? `${card.type}加入阵容，三张基本牌已齐，开始交锋。`
      : `${card.type}加入阵容，还需选择${3 - state.selected.length}张基本牌。`);
  }

  render();
  if (state.selected.length === 3) {
    state.locked = true;
    $("phaseLabel").textContent = "交锋";
    setTimeout(resolveRound, 320);
  }
}

function prepareEffectiveCards(cards, special, specialActive) {
  if (!specialActive || special.effectKey !== "doubleCount") return [...cards];
  const effective = [];
  cards.forEach(card => {
    effective.push(card);
    if (card.type === "道义" || card.type === "诡辩") effective.push({ ...card, virtual: true });
  });
  return effective;
}

function rawDamage(cards, opponentCards, special, specialActive) {
  const effective = prepareEffectiveCards(cards, special, specialActive);
  const counts = effective.reduce((all, card) => {
    all[card.type] = (all[card.type] || 0) + 1;
    return all;
  }, {});
  const same = Math.max(0, ...Object.values(counts));
  let harmony = same >= 3 ? 2 : same >= 2 ? 1.35 : 1;
  if (specialActive && special.effectKey === "doubleHarmony" && harmony > 1) {
    harmony = 1 + (harmony - 1) * 2;
  }

  let advantage = 0;
  effective.forEach(ourCard => opponentCards.forEach(enemyCard => {
    if (BEATS[ourCard.type] === enemyCard.type) advantage++;
    else if (BEATS[enemyCard.type] === ourCard.type) advantage--;
  }));
  const counter = Math.max(.55, Math.min(1.75, 1 + advantage * .15));
  const base = effective.reduce((sum, card) => sum + card.power, 0);
  let damage = Math.round(base * harmony * counter);
  if (specialActive && special.effectKey === "tripleDamage") damage *= 3;

  const effects = [];
  if (special) {
    effects.push(specialActive
      ? `${special.name}：${special.effect}`
      : `${special.name}：未呼应，缺少${special.affinity}牌`);
  }
  if (same >= 2) effects.push(`呼应：${same}张同类，伤害×${harmony.toFixed(2)}`);
  effects.push(advantage > 0 ? `克制占优×${counter.toFixed(2)}` : advantage < 0 ? `受到克制×${counter.toFixed(2)}` : "克制持平×1");
  return { damage, effects };
}

function calculateBattle() {
  let playerCards = [...state.selected];
  let enemyCards = [...state.enemyHand];
  const sharedNotes = [];
  const playerSpecialActive = isSpecialActive(state.special, state.selected);
  const enemySpecialActive = isSpecialActive(state.enemySpecial, state.enemyHand);

  if (playerSpecialActive && state.special.effectKey === "cancelFirst") {
    enemyCards = enemyCards.slice(1);
    sharedNotes.push("马谡令对方第一张基本牌无效");
  }
  if (enemySpecialActive && state.enemySpecial.effectKey === "cancelFirst") {
    playerCards = playerCards.slice(1);
    sharedNotes.push("对方马谡令我方第一张基本牌无效");
  }

  const playerResult = rawDamage(playerCards, enemyCards, state.special, playerSpecialActive);
  const enemyResult = rawDamage(enemyCards, playerCards, state.enemySpecial, enemySpecialActive);

  if (playerSpecialActive && state.special.effectKey === "zeroDamage") enemyResult.damage = 0;
  if (enemySpecialActive && state.enemySpecial.effectKey === "zeroDamage") playerResult.damage = 0;
  if (playerSpecialActive && state.special.effectKey === "reduceDamage") enemyResult.damage = Math.max(0, enemyResult.damage - 5);
  if (enemySpecialActive && state.enemySpecial.effectKey === "reduceDamage") playerResult.damage = Math.max(0, playerResult.damage - 5);

  playerResult.effects.push(...sharedNotes);
  enemyResult.effects.push(...sharedNotes);
  return { playerResult, enemyResult };
}

function resolveRound() {
  const { playerResult, enemyResult } = calculateBattle();
  state.enemyHp -= playerResult.damage;
  state.playerHp -= enemyResult.damage;
  render();
  document.querySelector(".game-shell").classList.add("damage-pop");
  setTimeout(() => document.querySelector(".game-shell").classList.remove("damage-pop"), 400);
  showResult(playerResult, enemyResult);
}

function resultBox(label, basics, special, result) {
  return `<div class="result-box"><b>${label}</b>${formationHTML(basics, special)}<strong>${result.damage}</strong><div class="formula">${result.effects.map(effect => `<div class="effect-line">${effect}</div>`).join("")}</div></div>`;
}

function showResult(playerResult, enemyResult) {
  const won = state.enemyHp <= 0;
  const lost = state.playerHp <= 0;
  const title = won ? "文斗告捷" : lost ? "辩局失利" : "本轮论辩";
  const note = won ? "对方论势已尽。" : lost ? "你的论势已尽。" : `对方剩余${Math.max(0, state.enemyHp)}，你剩余${Math.max(0, state.playerHp)}。`;
  $("phaseLabel").textContent = "结算";
  setStatus(note);
  $("modalContent").innerHTML = `<h2>${title}</h2><div class="result-board">${resultBox("我方", state.selected, state.special, playerResult)}${resultBox("对方", state.enemyHand, state.enemySpecial, enemyResult)}</div><p>${note}</p><button id="continueBtn" class="primary">${won ? "进入下一回" : lost ? "重新挑战" : "继续文斗"}</button>`;
  openModal();
  $("continueBtn").onclick = () => {
    closeModal();
    if (won) startGame((state.stage + 1) % STAGES.length, Math.min(MAX_PLAYER_HP, state.playerHp + 25));
    else if (lost) startGame(state.stage);
    else {
      state.selected = [];
      state.special = null;
      state.locked = false;
      state.round++;
      prepareEnemy();
      $("phaseLabel").textContent = "择策";
      setStatus("观察对方的新牌，重新构建你的论辩阵容。");
      render();
    }
  };
}

function showHelp() {
  $("modalContent").innerHTML = `<h2>玩法规则</h2>
    <div class="rules-list">
      <p><b>选牌</b><span>下方五列显示当前第一张，取走前不知道下一张。</span></p>
      <p><b>出阵</b><span>每轮选择3张基本牌，以及最多1张将牌或锦囊牌。</span></p>
      <p><b>时机</b><span>第三张基本牌选入后立即出阵，特殊牌需要提前选择。</span></p>
      <p><b>锁定</b><span>特殊牌选定后本轮不可更换；再次点击其他特殊牌不会取牌或推进牌列。</span></p>
      <p><b>牌池</b><span>基本牌70%，将牌24%，锦囊牌6%。</span></p>
      <p><b>阵营</b><span>将牌与至少1张基本牌同阵营才生效；锦囊牌无阵营限制。</span></p>
      <p><b>克制</b><span>道义克诡辩，诡辩克事理，事理克情感，情感克道义。</span></p>
      <p><b>呼应</b><span>两张同类伤害×1.35；三张同类伤害×2。</span></p>
    </div>
    <div class="damage-rule"><b>基础伤害</b><span>每张3点，三张共9点</span><em>最终伤害 = 9 × 呼应倍率 × 克制倍率 × 特殊牌效果</em></div>
    <p class="rule-note">对手由系统控制，每轮提前公开1张基本牌。具体将牌和锦囊效果以牌面为准。</p>
    <button id="helpCloseBtn" class="primary">开始文斗</button>`;
  openModal();
  $("helpCloseBtn").onclick = closeModal;
}

function setStatus(text) { $("status").textContent = text; }
function openModal() { $("modal").classList.remove("hidden"); }
function closeModal() { $("modal").classList.add("hidden"); }
$("helpBtn").onclick = showHelp;
$("restartBtn").onclick = () => startGame(state.stage);
$("modalClose").onclick = () => { if (!state.locked) closeModal(); };
$("modal").onclick = event => { if (event.target === $("modal") && !state.locked) closeModal(); };

startGame();
setTimeout(showHelp, 200);
