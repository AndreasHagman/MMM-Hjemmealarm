"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { computeView, remaining, formatSeconds } = require("../alarm-view");

const NOW = 1_800_000_000_000; // ms
const sec = NOW / 1000;

test("remaining teller ned og stopper på 0", () => {
	assert.strictEqual(remaining(sec - 15, 60, NOW), 45);
	assert.strictEqual(remaining(sec - 90, 60, NOW), 0);
	assert.strictEqual(remaining(sec + 5, 60, NOW), 60); // klokkeskjevhet: aldri over total
});

test("formatSeconds", () => {
	assert.strictEqual(formatSeconds(45), "45");
	assert.strictEqual(formatSeconds(60), "1:00");
	assert.strictEqual(formatSeconds(0), "0");
});

test("av: diskret i hjørnet, ingen overlay", () => {
	const v = computeView({ state: "disarmed", attributes: {}, lastChanged: sec }, "", true, NOW, NOW);
	assert.strictEqual(v.corner.text, "Alarm av");
	assert.strictEqual(v.corner.icon, "lock-open");
	assert.strictEqual(v.overlay, null);
});

test("arming borte: forlat hjemmet med 60 s", () => {
	const v = computeView({ state: "arming", attributes: { next_state: "armed_away" }, lastChanged: sec - 10 }, "", true, NOW, NOW);
	assert.strictEqual(v.overlay.title, "Alarmen aktiveres");
	assert.strictEqual(v.overlay.subtitle, "Forlat hjemmet");
	assert.strictEqual(v.overlay.countdown, "50");
});

test("arming natt: 10 s", () => {
	const v = computeView({ state: "arming", attributes: { next_state: "armed_night" }, lastChanged: sec - 3 }, "", true, NOW, NOW);
	assert.strictEqual(v.overlay.title, "Nattalarm aktiveres");
	assert.strictEqual(v.overlay.countdown, "7");
});

test("pending: dørnavn og 30 s nedtelling", () => {
	const v = computeView({ state: "pending", attributes: { previous_state: "armed_night" }, lastChanged: sec - 5 }, "Dørsensor kjøkkendør", true, NOW, NOW);
	assert.strictEqual(v.overlay.title, "Kjøkkendør åpnet");
	assert.strictEqual(v.overlay.countdown, "25");
	assert.strictEqual(v.overlay.cls, "hja-pending");
});

test("doorName rydder sensornavnet", () => {
	const { doorName } = require("../alarm-view");
	assert.strictEqual(doorName("Dørsensor kjøkkendør"), "Kjøkkendør");
	assert.strictEqual(doorName("Garasjeport"), "Garasjeport");
	assert.strictEqual(doorName(""), "En dør");
	assert.strictEqual(doorName("unknown"), "En dør");
});

test("triggered: rødt varsel med dør", () => {
	const v = computeView({ state: "triggered", attributes: {}, lastChanged: sec }, "Dørsensor hoveddør", true, NOW, NOW);
	assert.strictEqual(v.overlay.cls, "hja-triggered");
	assert.match(v.overlay.subtitle, /Hoveddør ble åpnet/);
});

test("mistet kontakt over 30 s gir advarsel, under 30 s beholder sist kjente", () => {
	const alarm = { state: "armed_away", attributes: {}, lastChanged: sec };
	assert.strictEqual(computeView(alarm, "", false, NOW - 31000, NOW).corner.cls, "hja-warn");
	assert.strictEqual(computeView(alarm, "", false, NOW - 5000, NOW).corner.text, "Alarm på");
	assert.strictEqual(computeView(null, "", false, 0, NOW).corner.cls, "hja-warn");
});

test("disarmFlash: bare ved overgang til disarmed fra en på-tilstand", () => {
	const { disarmFlash } = require("../alarm-view.js");
	assert.strictEqual(disarmFlash(null, "disarmed"), null);
	assert.strictEqual(disarmFlash("disarmed", "disarmed"), null);
	assert.strictEqual(disarmFlash("unavailable", "disarmed"), null);
	assert.strictEqual(disarmFlash("armed_night", "armed_night"), null);
	assert.strictEqual(disarmFlash("armed_night", "disarmed").subtitle, "Nattalarmen er slått av");
	assert.strictEqual(disarmFlash("armed_away", "disarmed").subtitle, "Velkommen hjem");
	assert.strictEqual(disarmFlash("pending", "disarmed", "armed_night").subtitle, "Nattalarmen er slått av");
	assert.strictEqual(disarmFlash("triggered", "disarmed", "armed_away").subtitle, "Alarmen er stoppet");
	assert.strictEqual(disarmFlash("arming", "disarmed").subtitle, "Aktiveringen er avbrutt");
	assert.strictEqual(disarmFlash("armed_away", "disarmed").title, "Alarmen er av");
});
