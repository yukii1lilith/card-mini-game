const TYPES = ["道义", "诡辩", "事理", "情感"];
const BEATS = { 道义: "诡辩", 诡辩: "事理", 事理: "情感", 情感: "道义" };
const MAX_PLAYER_HP = 150;
const BASIC_RATE = 0.60;
const GENERAL_RATE = 0.32;
const TACTIC_RATE = 0.08;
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

function normalCard(forcedType) {
  const type = TYPES.includes(forcedType)
    ? forcedType
    : TYPES[Math.floor(Math.random() * TYPES.length)];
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

function newBox(powerMax, opening = false) {
  const cards = Array.from({ length: 14 }, () => drawCard(powerMax));
  if (opening) cards[0] = normalCard(powerMax);
  return cards;
}

function startGame(stage = 0, playerHp = MAX_PLAYER_HP, defeated = 0, bout = 1, totalBouts = 1, lastEnemyRevealType = null, generalRoundsUsed = 0, tacticUnlocked = false, forceTacticOpening = false) {
  const config = STAGES[stage] || STAGES.at(-1);
  const enemyHp = 80 + defeated * 30;
  state = {
    stage,
    playerHp,
    enemyHp,
    enemyMaxHp: enemyHp,
    boxes: Array.from({ length: 5 }, () => newBox(config.maxPower, true)),
    lastTakenNames: Array(5).fill(null),
    selected: [],
    special: null,
    enemyHand: [],
    enemySpecial: null,
    enemyRevealIndex: 0,
    lastEnemyRevealType,
    locked: false,
    bout,
    totalBouts,
    generalRoundsUsed,
    tacticUnlocked,
    forceTacticOpening,
    tacticIntroductionPending: false,
    defeated
  };

  prepareOpeningRow();
  state.forceTacticOpening = false;
  prepareEnemy();
  render();
  $("phaseLabel").textContent = "择策";
  setStatus("观察对方的已知牌，从下方选择你的论辩阵容。");
}

function prepareEnemy() {
  const maxPower = STAGES[state.stage].maxPower;
  state.enemyHand = [normalCard(maxPower), normalCard(maxPower), normalCard(maxPower)];
  state.enemyRevealIndex = Math.floor(Math.random() * state.enemyHand.length);
  const availableTypes = TYPES.filter(type => type !== state.lastEnemyRevealType);
  const revealType = availableTypes[Math.floor(Math.random() * availableTypes.length)];
  state.enemyHand[state.enemyRevealIndex] = normalCard(revealType);
  state.lastEnemyRevealType = revealType;
  const availableSubtypes = new Set(
    state.boxes.map(box => box[0]).filter(card => card.kind === "special").map(card => card.subtype)
  );
  const availableSpecials = SPECIAL_DEFS.filter(card => availableSubtypes.has(card.subtype));
  state.enemySpecial = availableSpecials.length && Math.random() < GENERAL_RATE + TACTIC_RATE
    ? specialCard(availableSpecials[Math.floor(Math.random() * availableSpecials.length)].name)
    : null;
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

function specialLimitForRound(totalBouts) {
  if (totalBouts < 3) return 0;
  return state.tacticUnlocked ? 2 : 1;
}

function isSpecialUnlockedForRound(card, totalBouts) {
  if (card.kind !== "special") return true;
  if (card.subtype === "将牌") return totalBouts >= 3;
  if (card.subtype === "锦囊牌") return state.tacticUnlocked;
  return true;
}

function normalCardAvoiding(blockedNames) {
  const alternatives = TYPES.filter(type => !blockedNames.has(type));
  return normalCard(alternatives[Math.floor(Math.random() * alternatives.length)] || TYPES[0]);
}

function specialCardAvoiding(subtype, blockedNames) {
  const alternatives = SPECIAL_DEFS.filter(card =>
    card.subtype === subtype && !blockedNames.has(card.name)
  );
  const pool = alternatives.length ? alternatives : SPECIAL_DEFS.filter(card => card.subtype === subtype);
  return specialCard(pool[Math.floor(Math.random() * pool.length)].name);
}

function prepareOpeningRow() {
  const visibleCounts = {};
  state.boxes.forEach(box => {
    const current = box[0];
    if ((visibleCounts[current.name] || 0) >= 2) {
      const blocked = new Set(Object.keys(visibleCounts).filter(name => visibleCounts[name] >= 2));
      box[0] = normalCardAvoiding(blocked);
    }
    visibleCounts[box[0].name] = (visibleCounts[box[0].name] || 0) + 1;
  });

  const milestoneSubtype = state.forceTacticOpening
    ? "锦囊牌"
    : state.totalBouts === 3
    ? "将牌"
    : null;
  if (milestoneSubtype) {
    state.boxes[4][0] = specialCardAvoiding(milestoneSubtype, new Set());
  }
}

function prepareRefreshedColumn(index, previousName, forcedSubtype = null, displayRound = state.totalBouts) {
  const box = state.boxes[index];
  const otherVisible = state.boxes
    .map((otherBox, otherIndex) => otherIndex === index ? null : otherBox[0])
    .filter(Boolean);
  const nameCounts = otherVisible.reduce((counts, card) => {
    counts[card.name] = (counts[card.name] || 0) + 1;
    return counts;
  }, {});
  const blockedNames = new Set([
    previousName,
    ...Object.keys(nameCounts).filter(name => nameCounts[name] >= 2)
  ].filter(Boolean));

  if (forcedSubtype) {
    box.unshift(specialCardAvoiding(forcedSubtype, blockedNames));
    return;
  }

  const candidate = box[0];
  const visibleSpecials = otherVisible.filter(card => card.kind === "special").length;
  const specialAllowed = candidate.kind === "special" &&
    isSpecialUnlockedForRound(candidate, displayRound) &&
    visibleSpecials < specialLimitForRound(displayRound);
  const repeated = candidate.name === previousName || (nameCounts[candidate.name] || 0) >= 2;

  if (candidate.kind === "special" && specialAllowed && !repeated) return;
  if (candidate.kind === "normal" && !repeated) return;

  if (candidate.kind === "special" && specialAllowed) {
    box.unshift(specialCardAvoiding(candidate.subtype, blockedNames));
  } else {
    box.unshift(normalCardAvoiding(blockedNames));
  }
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
  $("stageTitle").textContent = `第${state.defeated + 1}回 · 第${state.bout}轮`;
  $("enemyName").textContent = config.name;
  $("enemyHpText").textContent = `${Math.max(0, state.enemyHp)} / ${state.enemyMaxHp}`;
  $("playerHpText").textContent = `${Math.max(0, state.playerHp)} / ${MAX_PLAYER_HP}`;
  $("enemyHpBar").style.width = `${Math.max(0, state.enemyHp / state.enemyMaxHp * 100)}%`;
  $("playerHpBar").style.width = `${Math.max(0, state.playerHp / MAX_PLAYER_HP * 100)}%`;
  $("selectionProgress").textContent = `基本牌 ${state.selected.length}/3 · ${specialProgressText(state.special, state.selected)}`;

  $("enemySlots").innerHTML = state.enemyHand.map((card, index) =>
    index === state.enemyRevealIndex ? cardHTML(card) : cardHTML({ hidden: true })
  ).join("");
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
    setStatus(`本轮已选择${state.special.name}，特殊牌不可更换；请从基本牌中继续选择。`);
    return;
  }

  state.boxes[index].shift();
  state.lastTakenNames[index] = card.name;
  if (!state.boxes[index].length) {
    state.boxes[index] = newBox(STAGES[state.stage].maxPower);
  }
  const completesRound = card.kind === "normal" && state.selected.length === 2;
  const nextTotalBouts = state.totalBouts + (completesRound ? 1 : 0);
  const unlocksTactic = completesRound &&
    state.special?.subtype === "将牌" &&
    state.generalRoundsUsed === 1 &&
    !state.tacticUnlocked;
  const forcedSubtype = completesRound && nextTotalBouts === 3
    ? "将牌"
    : unlocksTactic
      ? "锦囊牌"
      : null;
  prepareRefreshedColumn(index, card.name, forcedSubtype, nextTotalBouts);
  if (unlocksTactic) state.tacticIntroductionPending = true;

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
  if (state.special?.subtype === "将牌") {
    state.generalRoundsUsed++;
    if (state.generalRoundsUsed >= 2) state.tacticUnlocked = true;
  }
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
  if (lost) {
    $("phaseLabel").textContent = "终局";
    setStatus("本局文斗已经结束。");
    $("modalContent").innerHTML = `<section class="game-over-panel">
      <span class="end-seal">终</span>
      <h2>本局终了</h2>
      <p>本局共击败</p>
      <strong>${state.defeated}</strong>
      <em>位对手</em>
      <small>历经${state.totalBouts}轮 · 止于第${state.defeated + 1}回</small>
      <button id="continueBtn" class="primary">重新开始</button>
    </section>`;
    openModal();
    $("continueBtn").onclick = () => {
      closeModal();
      startGame(0, MAX_PLAYER_HP, 0, 1, 1, null);
    };
    return;
  }
  const title = won ? "文斗告捷" : "本轮论辩";
  const note = won
    ? "对方论势已尽，进入下一回。"
    : `对方剩余${Math.max(0, state.enemyHp)}，你剩余${Math.max(0, state.playerHp)}。`;
  $("phaseLabel").textContent = "结算";
  setStatus(note);
  $("modalContent").innerHTML = `<h2>${title}</h2><div class="result-board">${resultBox("对方", state.enemyHand, state.enemySpecial, enemyResult)}${resultBox("我方", state.selected, state.special, playerResult)}</div><p>${note}</p><button id="continueBtn" class="primary">${won ? "进入下一回" : "继续文斗"}</button>`;
  openModal();
  $("continueBtn").onclick = () => {
    closeModal();
    if (won) startGame(
      (state.stage + 1) % STAGES.length,
      MAX_PLAYER_HP,
      state.defeated + 1,
      1,
      state.totalBouts + 1,
      state.lastEnemyRevealType,
      state.generalRoundsUsed,
      state.tacticUnlocked,
      state.tacticIntroductionPending
    );
    else {
      state.selected = [];
      state.special = null;
      state.locked = false;
      state.bout++;
      state.totalBouts++;
      state.tacticIntroductionPending = false;
      prepareEnemy();
      $("phaseLabel").textContent = "择策";
      setStatus("观察对方的新牌，重新构建你的论辩阵容。");
      render();
    }
  };
}

function showHelp() {
  $("modalContent").innerHTML = `<h2>如何文斗</h2>
    <div class="rules-list">
      <p><b>胜负</b><span>使敌手论势归零即可取胜并进入下一回；若我方论势归零，则本局结束。</span></p>
      <p><b>出阵</b><span>选择3张基本牌；第三张选定后立即交锋。</span></p>
      <p><b>特殊</b><span>第三张前可选1张。将牌需同阵营，锦囊直接生效。</span></p>
      <p><b>克制</b><span>道义 → 诡辩 → 事理 → 情感 → 道义。</span></p>
      <p><b>呼应</b><span>每张3点；同类2张×1.35，3张×2。</span></p>
      <p><b>连战</b><span>每回我方论势恢复至150，对手论势逐回增加。</span></p>
    </div>
    <button id="helpCloseBtn" class="primary">知道了</button>`;
  openModal();
  $("helpCloseBtn").onclick = closeModal;
}

function setStatus(text) { $("status").textContent = text; }
function openModal() { $("modal").classList.remove("hidden"); }
function closeModal() { $("modal").classList.add("hidden"); }
$("helpBtn").onclick = showHelp;
$("restartBtn").onclick = () => startGame(0, MAX_PLAYER_HP, 0, 1, 1, null);
$("modalClose").onclick = () => { if (!state.locked) closeModal(); };
$("modal").onclick = event => { if (event.target === $("modal") && !state.locked) closeModal(); };

startGame();
setTimeout(showHelp, 200);
