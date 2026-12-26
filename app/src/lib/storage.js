// localStorage autosave / 續玩（新 key：gear_consult_diag_game_v1）
// 舊 key gear_consult_diag_v2 唔讀、唔改。
export const GAME_STORE = "gear_consult_diag_game_v1";

export function loadGame() {
  try {
    const raw = localStorage.getItem(GAME_STORE);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return null;
    const out = {
      answers: saved.answers && typeof saved.answers === "object" ? saved.answers : {},
      screen: saved.screen === "journey" || saved.screen === "report" ? saved.screen : "landing",
      stationIndex: typeof saved.stationIndex === "number" ? saved.stationIndex : 0,
      questionIndex: typeof saved.questionIndex === "number" ? saved.questionIndex : 0,
      hintsOn: typeof saved.hintsOn === "boolean" ? saved.hintsOn : false,
      savedAt: typeof saved.savedAt === "number" ? saved.savedAt : 0,
    };
    return out;
  } catch (e) {
    return null;
  }
}

export function saveGame(data) {
  try {
    localStorage.setItem(
      GAME_STORE,
      JSON.stringify({
        answers: data.answers || {},
        screen: data.screen || "landing",
        stationIndex: data.stationIndex || 0,
        questionIndex: data.questionIndex || 0,
        hintsOn: !!data.hintsOn,
        savedAt: Date.now(),
      })
    );
  } catch (e) {
    /* localStorage 唔可用時靜靜失敗，遊戲照玩 */
  }
}

export function clearGame() {
  try {
    localStorage.removeItem(GAME_STORE);
  } catch (e) {
    /* ignore */
  }
}
