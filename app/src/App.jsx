import { useEffect, useRef, useState } from "react";
import {
  stepList,
  qView,
  isAnswerEmpty,
  isStationAnswered,
  isAngleComplete,
  countAnswered,
  ANGLE_ORDER,
} from "./lib/diagnostic.js";
import { loadGame, saveGame, clearGame } from "./lib/storage.js";
import { unlockAudio, setAudioMuted, playSfx } from "./lib/audio.js";
import { bridge } from "./game/bridge.js";
import { ROUTE_BASE, GEM_COLORS } from "./game/stationMeta.js";
import GameWorld from "./game/GameWorld.jsx";
import Landing from "./components/Landing.jsx";
import GameHud from "./components/GameHud.jsx";
import DialogueCard from "./components/DialogueCard.jsx";
import Report from "./components/Report.jsx";

function computeVisited(answers, list, currentIndex, screen) {
  if (screen === "report") {
    return list.map(function (st) {
      return st.id;
    });
  }
  const out = [];
  list.forEach(function (st, i) {
    if (i < currentIndex) {
      out.push(st.id);
      return;
    }
    if (i > currentIndex) {
      if (isStationAnswered(st, answers)) out.push(st.id);
      else if (st.id === "founder" && (answers.f1 || answers.f2 || answers.f3)) out.push(st.id);
    }
  });
  return out;
}

function allRequiredAnswered(answers) {
  const list = stepList(answers);
  return list.every(function (st) {
    return st.questions.every(function (q) {
      const v = qView(q, answers);
      if (!v || !v.required) return true;
      return !isAnswerEmpty(answers[q.id]);
    });
  });
}

function anglesDoneSet(answers) {
  return new Set(
    ANGLE_ORDER.filter(function (k) {
      return isAngleComplete(k, answers);
    })
  );
}

export default function App() {
  const bootRef = useRef(null);
  if (bootRef.current === null) {
    const saved = loadGame();
    let valid = null;
    if (saved) {
      const hasProgress =
        saved.screen === "journey" || saved.screen === "report" || countAnswered(saved.answers) > 0;
      if (hasProgress) valid = saved;
    }
    bootRef.current = { saved: valid };
  }
  const savedBoot = bootRef.current.saved;

  const [answers, setAnswers] = useState(savedBoot ? savedBoot.answers : {});
  const [screen, setScreen] = useState("landing");
  const [stationIndex, setStationIndex] = useState(savedBoot ? savedBoot.stationIndex : 0);
  const [questionIndex, setQuestionIndex] = useState(savedBoot ? savedBoot.questionIndex : 0);
  const [hintsOn, setHintsOn] = useState(savedBoot ? savedBoot.hintsOn : false);
  const [cardOpen, setCardOpen] = useState(false);
  const [hasSaved, setHasSaved] = useState(!!savedBoot);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState({ msg: "", id: 0 });
  const [flyGem, setFlyGem] = useState(null);
  const [transitioning, setTransitioning] = useState(false);
  const [reducedMotion] = useState(function () {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  });

  const resumeRef = useRef(savedBoot);
  const answersRef = useRef(answers);
  const screenRef = useRef(screen);
  const stationIndexRef = useRef(stationIndex);
  const questionIndexRef = useRef(questionIndex);
  const hintsOnRef = useRef(hintsOn);
  const cardOpenRef = useRef(cardOpen);
  const transitioningRef = useRef(false);
  const allAnglesDoneRef = useRef(anglesDoneSet(answers).size === 4);
  const completedAnglesRef = useRef(anglesDoneSet(answers));
  const gemSlotRefs = useRef({});
  const toastTimerRef = useRef(null);

  answersRef.current = answers;
  screenRef.current = screen;
  stationIndexRef.current = stationIndex;
  questionIndexRef.current = questionIndex;
  hintsOnRef.current = hintsOn;
  cardOpenRef.current = cardOpen;

  function setAnswersBoth(next) {
    answersRef.current = next;
    setAnswers(next);
  }
  function setScreenBoth(next) {
    screenRef.current = next;
    setScreen(next);
  }
  function setStationIndexBoth(next) {
    stationIndexRef.current = next;
    setStationIndex(next);
  }
  function setQuestionIndexBoth(next) {
    questionIndexRef.current = next;
    setQuestionIndex(next);
  }
  function setHintsOnBoth(next) {
    hintsOnRef.current = next;
    setHintsOn(next);
  }
  function setCardOpenBoth(next) {
    cardOpenRef.current = next;
    setCardOpen(next);
  }

  function persist(overrides) {
    const o = overrides || {};
    saveGame({
      answers: o.answers !== undefined ? o.answers : answersRef.current,
      screen: o.screen !== undefined ? o.screen : screenRef.current,
      stationIndex: o.stationIndex !== undefined ? o.stationIndex : stationIndexRef.current,
      questionIndex: o.questionIndex !== undefined ? o.questionIndex : questionIndexRef.current,
      hintsOn: o.hintsOn !== undefined ? o.hintsOn : hintsOnRef.current,
    });
  }

  function showToast(msg) {
    setToast({ msg: msg, id: Date.now() + Math.random() });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(function () {
      setToast({ msg: "", id: 0 });
    }, 1900);
  }

  /* ------------------------------------------------------------- derived world */

  const steps = stepList(answers);
  const safeIdx = Math.max(0, Math.min(stationIndex, Math.max(steps.length - 1, 0)));
  const currentStation = steps[safeIdx] || null;
  const currentKey = screen === "journey" && currentStation ? currentStation.id : null;
  const activeKeys = steps
    .map(function (s) {
      return s.id;
    })
    .concat("report");
  const visitedKeys = computeVisited(answers, steps, safeIdx, screen);
  const activeStr = activeKeys.join(",");
  const visitedStr = visitedKeys.join(",");
  const allRequiredDone = allRequiredAnswered(answers);
  const safeQuestionIndex = currentStation && currentStation.questions && currentStation.questions.length
    ? Math.max(0, Math.min(questionIndex, currentStation.questions.length - 1))
    : 0;

  /* --------------------------------------------------------------- world sync */

  useEffect(
    function () {
      if (screen === "report") {
        bridge.command("setMode", "report");
        return;
      }
      if (screen === "landing") {
        bridge.command("setMode", "landing");
        bridge.command("setWorld", { currentKey: null, visitedKeys: [], activeKeys: ROUTE_BASE });
        return;
      }
      bridge.command("setMode", "journey");
      bridge.command("setWorld", { currentKey: currentKey, visitedKeys: visitedKeys, activeKeys: activeKeys });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [screen, currentKey, visitedStr, activeStr]
  );

  useEffect(
    function () {
      try {
        if (screen === "landing") document.title = "GEAR 目的探索之旅｜AI 顧問初步診斷";
        else if (screen === "journey" && currentStation) document.title = currentStation.title + "｜GEAR 目的探索之旅";
      } catch (e) {
        /* ignore */
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [screen, currentStation && currentStation.id]
  );

  useEffect(function () {
    function onFirst() {
      unlockAudio();
    }
    window.addEventListener("pointerdown", onFirst, { passive: true });
    window.addEventListener("keydown", onFirst);
    return function () {
      window.removeEventListener("pointerdown", onFirst);
      window.removeEventListener("keydown", onFirst);
    };
  }, []);

  /* -------------------------------------------------------------- world events */

  function handleWorldReady() {
    if (screenRef.current === "report") {
      bridge.command("setMode", "report");
      return;
    }
    if (screenRef.current === "journey") {
      const list = stepList(answersRef.current);
      const idx = Math.max(0, Math.min(stationIndexRef.current, Math.max(list.length - 1, 0)));
      const st = list[idx];
      if (!st) return;
      const active = list
        .map(function (s) {
          return s.id;
        })
        .concat("report");
      const visited = computeVisited(answersRef.current, list, idx, "journey");
      bridge.command("setMode", "journey");
      bridge.command("placePlayer", {
        currentKey: st.id,
        visitedKeys: visited,
        activeKeys: active,
        cardOpen: cardOpenRef.current,
      });
      return;
    }
    bridge.command("setMode", "landing");
    bridge.command("setWorld", { currentKey: null, visitedKeys: [], activeKeys: ROUTE_BASE });
  }

  function openStationCardAt(idx, qi) {
    const list = stepList(answersRef.current);
    if (!list.length) return;
    const safe = Math.max(0, Math.min(idx, list.length - 1));
    const st = list[safe];
    const safeQi =
      st.questions && st.questions.length
        ? Math.max(0, Math.min(qi || 0, st.questions.length - 1))
        : 0;
    setStationIndexBoth(safe);
    setQuestionIndexBoth(safeQi);
    setCardOpenBoth(true);
    if (screenRef.current !== "journey") setScreenBoth("journey");
    persist({ screen: "journey", stationIndex: safe, questionIndex: safeQi });
    const active = list
      .map(function (s) {
        return s.id;
      })
      .concat("report");
    const visited = computeVisited(answersRef.current, list, safe, "journey");
    bridge.command("openCard", { currentKey: st.id, visitedKeys: visited, activeKeys: active });
    playSfx("click");
  }

  function handleStationReach(key) {
    if (screenRef.current !== "journey" || cardOpenRef.current) return;
    const list = stepList(answersRef.current);
    const idx = list.findIndex(function (s) {
      return s.id === key;
    });
    if (idx < 0 || idx !== stationIndexRef.current) return;
    openStationCardAt(idx, questionIndexRef.current);
  }

  function handleOpenStation(key) {
    if (screenRef.current !== "journey") return;
    const list = stepList(answersRef.current);
    const idx = list.findIndex(function (s) {
      return s.id === key;
    });
    if (idx < 0) return;
    const qi = idx === stationIndexRef.current ? questionIndexRef.current : 0;
    openStationCardAt(idx, qi);
  }

  function handleLockedStation(key) {
    if (key === "report" && allRequiredAnswered(answersRef.current)) {
      finishToReport();
      return;
    }
    showToast("完成前面嘅站點，呢度就會為你打開。");
  }

  /* ---------------------------------------------------------- landing actions */

  function handleStartFresh() {
    clearGame();
    resumeRef.current = null;
    const empty = {};
    setAnswersBoth(empty);
    setStationIndexBoth(0);
    setQuestionIndexBoth(0);
    setHintsOnBoth(false);
    setCardOpenBoth(true);
    setScreenBoth("journey");
    setHasSaved(true);
    allAnglesDoneRef.current = false;
    completedAnglesRef.current = new Set();
    transitioningRef.current = false;
    setTransitioning(false);
    saveGame({ answers: empty, screen: "journey", stationIndex: 0, questionIndex: 0, hintsOn: false });
    const list = stepList(empty);
    const active = list
      .map(function (s) {
        return s.id;
      })
      .concat("report");
    bridge.command("setMode", "journey");
    bridge.command("placePlayer", { currentKey: list[0].id, visitedKeys: [], activeKeys: active, cardOpen: true });
    playSfx("next");
  }

  function handleResume() {
    const saved = resumeRef.current;
    if (!saved) {
      handleStartFresh();
      return;
    }
    if (saved.screen === "report") {
      setScreenBoth("report");
      setHasSaved(true);
      persist({ screen: "report" });
      playSfx("next");
      return;
    }
    const list = stepList(answersRef.current);
    const idx = Math.max(0, Math.min(saved.stationIndex || 0, Math.max(list.length - 1, 0)));
    const st = list[idx];
    const qi =
      st.questions && st.questions.length
        ? Math.max(0, Math.min(saved.questionIndex || 0, st.questions.length - 1))
        : 0;
    setStationIndexBoth(idx);
    setQuestionIndexBoth(qi);
    setCardOpenBoth(true);
    setScreenBoth("journey");
    setHasSaved(true);
    const active = list
      .map(function (s) {
        return s.id;
      })
      .concat("report");
    const visited = computeVisited(answersRef.current, list, idx, "journey");
    persist({ screen: "journey", stationIndex: idx, questionIndex: qi });
    bridge.command("setMode", "journey");
    bridge.command("placePlayer", { currentKey: st.id, visitedKeys: visited, activeKeys: active, cardOpen: true });
    playSfx("next");
  }

  /* ----------------------------------------------------------- card interactions */

  function handleAnswer(qid, value) {
    const prev = answersRef.current;
    const next = Object.assign({}, prev, { [qid]: value });
    if (qid === "persona" && prev.persona !== value) {
      delete next.scope;
    }
    setAnswersBoth(next);
    persist({ answers: next });
  }

  function handleToggleHints() {
    const next = !hintsOnRef.current;
    setHintsOnBoth(next);
    persist({ hintsOn: next });
    playSfx("toggle");
  }

  function handleNext() {
    const list = stepList(answersRef.current);
    const idx = Math.min(stationIndexRef.current, list.length - 1);
    const st = list[idx];
    if (!st) return true;
    if (st.echo) {
      completeCurrentStation(idx, list);
      return true;
    }
    const qi = Math.max(0, Math.min(questionIndexRef.current, st.questions.length - 1));
    const q = st.questions[qi];
    if (!q) {
      completeCurrentStation(idx, list);
      return true;
    }
    const view = qView(q, answersRef.current);
    if (view && view.required && isAnswerEmpty(answersRef.current[q.id])) {
      playSfx("error");
      return false;
    }
    let nextQi = -1;
    for (let i = qi + 1; i < st.questions.length; i++) {
      if (qView(st.questions[i], answersRef.current)) {
        nextQi = i;
        break;
      }
    }
    if (nextQi >= 0) {
      setQuestionIndexBoth(nextQi);
      persist({ questionIndex: nextQi });
      playSfx("next");
      return true;
    }
    completeCurrentStation(idx, list);
    return true;
  }

  function handlePrevQuestion() {
    const list = stepList(answersRef.current);
    const st = list[Math.min(stationIndexRef.current, list.length - 1)];
    if (!st) return;
    const qi = questionIndexRef.current;
    for (let i = qi - 1; i >= 0; i--) {
      if (qView(st.questions[i], answersRef.current)) {
        setQuestionIndexBoth(i);
        persist({ questionIndex: i });
        playSfx("click");
        return;
      }
    }
  }

  function handlePrevStation() {
    if (stationIndexRef.current > 0) {
      openStationCardAt(stationIndexRef.current - 1, 0);
    }
  }

  function handleCloseCard() {
    setCardOpenBoth(false);
    bridge.command("closeCard");
    playSfx("click");
  }

  function handleGoToStation() {
    if (screenRef.current !== "journey") return;
    const list = stepList(answersRef.current);
    const idx = Math.max(0, Math.min(stationIndexRef.current, list.length - 1));
    openStationCardAt(idx, questionIndexRef.current);
  }

  function triggerGemFly(angleKey) {
    if (reducedMotion) return;
    const slot = gemSlotRefs.current[angleKey];
    if (!slot) return;
    const rect = slot.getBoundingClientRect();
    const fromX = window.innerWidth / 2;
    const fromY = window.innerHeight * 0.52;
    setFlyGem({
      id: Date.now() + angleKey,
      color: GEM_COLORS[angleKey],
      letter: angleKey,
      fromX: fromX,
      fromY: fromY,
      dx: rect.left + rect.width / 2 - fromX,
      dy: rect.top + rect.height / 2 - fromY,
    });
  }

  function completeCurrentStation(idx, list) {
    const st = list[idx];
    if (!st) return;
    const active = list
      .map(function (s) {
        return s.id;
      })
      .concat("report");
    bridge.command("burst", st.id);
    if (st.angle) playSfx("gem");
    else playSfx("station");

    if (st.angle && isAngleComplete(st.angle, answersRef.current)) {
      if (!completedAnglesRef.current.has(st.angle)) {
        completedAnglesRef.current.add(st.angle);
        triggerGemFly(st.angle);
      }
    }
    if (completedAnglesRef.current.size === 4 && !allAnglesDoneRef.current) {
      allAnglesDoneRef.current = true;
      bridge.command("celebrateAll");
      playSfx("complete");
      showToast("四角度完成！");
    }

    const nextIdx = idx + 1;
    if (nextIdx < list.length) {
      const nextSt = list[nextIdx];
      const visited = computeVisited(answersRef.current, list, nextIdx, "journey");
      setStationIndexBoth(nextIdx);
      setQuestionIndexBoth(0);
      setCardOpenBoth(false);
      persist({ screen: "journey", stationIndex: nextIdx, questionIndex: 0 });
      bridge.command("advanceTo", {
        currentKey: nextSt.id,
        visitedKeys: visited,
        activeKeys: active,
        autoWalk: true,
      });
    } else {
      finishToReport(list);
    }
  }

  function finishToReport(listArg) {
    if (transitioningRef.current) return;
    transitioningRef.current = true;
    const list = listArg || stepList(answersRef.current);
    const active = list
      .map(function (s) {
        return s.id;
      })
      .concat("report");
    const visited = list
      .map(function (s) {
        return s.id;
      })
      .concat("report");
    setCardOpenBoth(false);
    setTransitioning(true);
    bridge.command("setWorld", { currentKey: null, visitedKeys: visited, activeKeys: active });
    bridge.command("focusStation", "report");
    bridge.command("burst", "report");
    playSfx("complete");
    const delay = reducedMotion ? 60 : 650;
    window.setTimeout(function () {
      try {
        const lastIdx = Math.max(list.length - 1, 0);
        setStationIndexBoth(lastIdx);
        setQuestionIndexBoth(0);
        setCardOpenBoth(false);
        setScreenBoth("report");
        setTransitioning(false);
        transitioningRef.current = false;
        persist({ screen: "report", stationIndex: lastIdx, questionIndex: 0 });
        window.scrollTo(0, 0);
      } catch (e) {
        transitioningRef.current = false;
        setTransitioning(false);
      }
    }, delay);
  }

  function handleOpenReport() {
    if (allRequiredAnswered(answersRef.current)) finishToReport();
    else showToast("仲有必答題未完成。");
  }

  /* ------------------------------------------------------------ report actions */

  function handleEditAnswers() {
    const list = stepList(answersRef.current);
    if (!list.length) return;
    setScreenBoth("journey");
    setStationIndexBoth(0);
    setQuestionIndexBoth(0);
    setCardOpenBoth(true);
    allAnglesDoneRef.current = anglesDoneSet(answersRef.current).size === 4;
    const active = list
      .map(function (s) {
        return s.id;
      })
      .concat("report");
    const visited = computeVisited(answersRef.current, list, 0, "journey");
    persist({ screen: "journey", stationIndex: 0, questionIndex: 0 });
    bridge.command("setMode", "journey");
    bridge.command("placePlayer", {
      currentKey: list[0].id,
      visitedKeys: visited,
      activeKeys: active,
      cardOpen: true,
    });
    playSfx("next");
  }

  function handleRestartAll() {
    clearGame();
    resumeRef.current = null;
    setAnswersBoth({});
    setScreenBoth("landing");
    setStationIndexBoth(0);
    setQuestionIndexBoth(0);
    setHintsOnBoth(false);
    setCardOpenBoth(false);
    setHasSaved(false);
    setFlyGem(null);
    transitioningRef.current = false;
    setTransitioning(false);
    allAnglesDoneRef.current = false;
    completedAnglesRef.current = new Set();
    bridge.command("setMode", "landing");
    bridge.command("setWorld", { currentKey: null, visitedKeys: [], activeKeys: ROUTE_BASE });
    try {
      window.scrollTo(0, 0);
    } catch (e) {
      /* ignore */
    }
    playSfx("click");
  }

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setAudioMuted(next);
    if (!next) playSfx("click");
  }

  /* --------------------------------------------------------------- landing info */

  let savedInfo = null;
  if (hasSaved && resumeRef.current) {
    const s = resumeRef.current;
    const list = stepList(answers);
    if (s.screen === "report") {
      savedInfo = "上次已完成，報告仍然保存喺你部裝置。";
    } else {
      const idx = Math.max(0, Math.min(s.stationIndex || 0, Math.max(list.length - 1, 0)));
      savedInfo = "上次進度：第 " + (idx + 1) + " / " + list.length + " 站 · 已自動儲存";
    }
  }

  /* ------------------------------------------------------------- next button text */

  let buttonLabel = "開始回答";
  if (currentStation) {
    const anyAns = currentStation.questions.some(function (q) {
      return answers[q.id] !== undefined && answers[q.id] !== "";
    });
    if (isStationAnswered(currentStation, answers) && currentStation.id !== "founder") buttonLabel = "前往下一站";
    else if (anyAns || (safeQuestionIndex > 0 && safeIdx === stationIndex)) buttonLabel = "繼續回答";
    else if (safeIdx > 0) buttonLabel = "前往下一站";
    else buttonLabel = "開始回答";
  }

  return (
    <div className={"app" + (screen === "report" ? " is-report" : "")} data-screen={screen}>
      <GameWorld
        hidden={screen === "report"}
        reducedMotion={reducedMotion}
        onReady={handleWorldReady}
        onStationReach={handleStationReach}
        onOpenStation={handleOpenStation}
        onLockedStation={handleLockedStation}
      />

      {screen === "landing" ? (
        <Landing
          hasSaved={hasSaved}
          savedInfo={savedInfo}
          onStart={handleStartFresh}
          onResume={handleResume}
          onRestart={handleStartFresh}
        />
      ) : null}

      {screen === "journey" ? (
        <>
          <GameHud
            steps={steps}
            stationIndex={safeIdx}
            currentStation={currentStation}
            answers={answers}
            muted={muted}
            onToggleMute={handleToggleMute}
            onPrevStation={handlePrevStation}
            onGoToStation={handleGoToStation}
            onOpenReport={handleOpenReport}
            allRequiredDone={allRequiredDone}
            cardOpen={cardOpen}
            buttonLabel={buttonLabel}
            gemRefs={gemSlotRefs}
          />
          {cardOpen && currentStation ? (
            <DialogueCard
              station={currentStation}
              stationIndex={safeIdx}
              totalStations={steps.length}
              answers={answers}
              questionIndex={safeQuestionIndex}
              hintsOn={hintsOn}
              onAnswer={handleAnswer}
              onNext={handleNext}
              onPrevQuestion={handlePrevQuestion}
              onPrevStation={handlePrevStation}
              onClose={handleCloseCard}
              onToggleHints={handleToggleHints}
              reducedMotion={reducedMotion}
            />
          ) : null}
        </>
      ) : null}

      {screen === "report" ? (
        <Report
          answers={answers}
          onEdit={handleEditAnswers}
          onRestart={handleRestartAll}
          onToast={showToast}
          reducedMotion={reducedMotion}
        />
      ) : null}

      {flyGem ? (
        <div
          key={flyGem.id}
          className="gem-fly"
          aria-hidden="true"
          style={{
            left: flyGem.fromX + "px",
            top: flyGem.fromY + "px",
            "--gem": flyGem.color,
            "--dx": flyGem.dx + "px",
            "--dy": flyGem.dy + "px",
          }}
          onAnimationEnd={function () {
            setFlyGem(null);
          }}
        >
          <b>{flyGem.letter}</b>
        </div>
      ) : null}

      {transitioning ? (
        <div className="scene-transition" data-testid="scene-transition" aria-hidden="true">
          <div className="scene-transition-inner">
            <span className="transition-kicker">旅程完成</span>
            <span className="transition-title">前往報告殿堂</span>
          </div>
        </div>
      ) : null}

      <div className={"toast" + (toast.msg ? " show" : "")} id="toast" role="status" aria-live="polite">
        {toast.msg}
      </div>
    </div>
  );
}
