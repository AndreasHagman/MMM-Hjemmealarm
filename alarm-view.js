/* Ren logikk: fra HA-tilstand til det speilet skal vise. Brukes både i nettleseren og i testene. */
(function (root) {
	"use strict";

	const DEFAULTS = {
		armingTimes: { armed_away: 60, armed_night: 10 },
		delayTimes: { armed_away: 30, armed_night: 30 },
		disarmHint: "Trykk av-knappen på BILRESA",
		staleAfterSeconds: 30
	};

	function remaining (lastChangedSec, totalSec, nowMs) {
		if (typeof lastChangedSec !== "number" || typeof totalSec !== "number") return null;
		const left = Math.ceil(lastChangedSec + totalSec - nowMs / 1000);
		return Math.max(0, Math.min(totalSec, left));
	}

	function formatSeconds (s) {
		if (s === null || s === undefined) return "";
		const m = Math.floor(s / 60);
		const r = s % 60;
		return m > 0 ? `${m}:${String(r).padStart(2, "0")}` : String(r);
	}

	// «Dørsensor kjøkkendør» → «Kjøkkendør». Tom eller ukjent → «En dør».
	function doorName (kilde) {
		let s = (kilde && kilde !== "unknown" && kilde !== "unavailable" && kilde.trim()) || "";
		s = s.replace(/^(dørsensor|dorsensor|sensor)\s+/i, "");
		if (!s) return "En dør";
		return s.charAt(0).toUpperCase() + s.slice(1);
	}

	/**
	 * @param {object} alarm  { state, attributes, lastChanged (sek, epoch) } eller null
	 * @param {string} kilde  input_text.alarm_kilde (dørnavn), kan være tom
	 * @param {boolean} connected  har node_helper kontakt med HA
	 * @param {number} lastContactMs  sist vi hørte fra HA
	 * @param {number} nowMs
	 * @param {object} cfg  modulens config (overstyrer DEFAULTS)
	 * @returns {{corner: {text, icon, cls}, overlay: null | {cls, title, subtitle, countdown}}}
	 */
	function computeView (alarm, kilde, connected, lastContactMs, nowMs, cfg) {
		const c = Object.assign({}, DEFAULTS, cfg || {});
		const armingTimes = Object.assign({}, DEFAULTS.armingTimes, c.armingTimes);
		const delayTimes = Object.assign({}, DEFAULTS.delayTimes, c.delayTimes);
		const stale = !connected && (nowMs - (lastContactMs || 0)) / 1000 > c.staleAfterSeconds;

		if (!alarm || stale || alarm.state === "unavailable" || alarm.state === "unknown") {
			return {
				corner: { text: "Ingen kontakt med alarmen", icon: "triangle-exclamation", cls: "hja-warn" },
				overlay: null
			};
		}

		const st = alarm.state;
		const a = alarm.attributes || {};
		const dor = doorName(kilde);

		switch (st) {
			case "disarmed":
				return { corner: { text: "Alarm av", icon: "lock-open", cls: "hja-dim" }, overlay: null };
			case "armed_away":
				return { corner: { text: "Alarm på", icon: "lock", cls: "hja-on" }, overlay: null };
			case "armed_night":
				return { corner: { text: "Nattalarm på", icon: "moon", cls: "hja-on" }, overlay: null };
			case "armed_home":
				return { corner: { text: "Hjemmealarm på", icon: "house", cls: "hja-on" }, overlay: null };
			case "arming": {
				const next = a.next_state || "armed_away";
				const night = next === "armed_night";
				return {
					corner: { text: night ? "Nattalarm aktiveres" : "Alarm aktiveres", icon: night ? "moon" : "lock", cls: "hja-on" },
					overlay: {
						cls: "hja-arming",
						title: night ? "Nattalarm aktiveres" : "Alarmen aktiveres",
						subtitle: night ? "God natt" : "Forlat hjemmet",
						countdown: formatSeconds(remaining(alarm.lastChanged, armingTimes[next] ?? 60, nowMs))
					}
				};
			}
			case "pending": {
				const prev = a.previous_state || "armed_away";
				return {
					corner: { text: "Alarm om litt", icon: "triangle-exclamation", cls: "hja-alert" },
					overlay: {
						cls: "hja-pending",
						title: `${dor} åpnet`,
						subtitle: `Slå av alarmen – ${c.disarmHint.charAt(0).toLowerCase()}${c.disarmHint.slice(1)}`,
						countdown: formatSeconds(remaining(alarm.lastChanged, delayTimes[prev] ?? 30, nowMs))
					}
				};
			}
			case "triggered":
				return {
					corner: { text: "ALARM", icon: "bell", cls: "hja-alert" },
					overlay: {
						cls: "hja-triggered",
						title: "ALARMEN GÅR",
						subtitle: `${dor} ble åpnet\n${c.disarmHint}`,
						countdown: ""
					}
				};
			default:
				return { corner: { text: `Alarm: ${st}`, icon: "shield-halved", cls: "hja-dim" }, overlay: null };
		}
	}


	/**
	 * Kort grønn bekreftelse på hele skjermen når alarmen slås av.
	 * Vises bare ved en faktisk overgang til «disarmed», ikke ved oppstart eller ny tilkobling.
	 * @param {string|null} prevState forrige tilstand som modulen så
	 * @param {string|null} newState ny tilstand
	 * @param {string} [prevMode] modusen som var på (armed_away eller armed_night)
	 * @returns {null | {title, subtitle}}
	 */
	function disarmFlash (prevState, newState, prevMode) {
		if (newState !== "disarmed" || !prevState) return null;
		if (["disarmed", "unavailable", "unknown"].includes(prevState)) return null;
		const mode = ["pending", "triggered"].includes(prevState) ? prevMode : prevState;
		let subtitle = "";
		if (prevState === "triggered") subtitle = "Alarmen er stoppet";
		else if (prevState === "arming") subtitle = "Aktiveringen er avbrutt";
		else if (mode === "armed_night") subtitle = "Nattalarmen er slått av";
		else subtitle = "Velkommen hjem";
		return { title: "Alarmen er av", subtitle };
	}

	const api = { computeView, disarmFlash, remaining, formatSeconds, doorName, DEFAULTS };
	if (typeof module !== "undefined" && module.exports) module.exports = api;
	else root.HjemmealarmView = api;
})(typeof window !== "undefined" ? window : globalThis);
