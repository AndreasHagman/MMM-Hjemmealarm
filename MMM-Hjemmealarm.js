/* global Module, HjemmealarmView */

/*
 * MMM-Hjemmealarm
 * Viser hjemmealarmen fra Home Assistant: en diskret status i hjørnet, og store nedtellinger
 * eller et alarmvarsel i et fullskjermlag over resten av speilet.
 */
Module.register("MMM-Hjemmealarm", {
	defaults: {
		haUrl: "http://10.0.0.24",
		token: "", // long-lived token for en egen HA-bruker uten admin
		alarmEntity: "alarm_control_panel.hjemmealarm",
		sourceEntity: "input_text.alarm_kilde",
		armingTimes: { armed_away: 60, armed_night: 10 },
		delayTimes: { armed_away: 30, armed_night: 30 },
		disarmHint: "Trykk av-knappen på BILRESA",
		staleAfterSeconds: 30,
		reconnectInterval: 10
	},

	getScripts () {
		return [this.file("alarm-view.js")];
	},

	getStyles () {
		return ["font-awesome.css", this.file("MMM-Hjemmealarm.css")];
	},

	start () {
		this.payload = { connected: false, alarm: null, kilde: "" };
		this.lastContact = Date.now(); // gi tilkoblingen litt tid ved oppstart
		this.overlayEl = null;
		this.lastCorner = "";
		this.sendSocketNotification("HJA_CONFIG", this.config);
		this.tick = setInterval(() => this.render(), 1000);
	},

	socketNotificationReceived (notification, payload) {
		if (notification !== "HJA_STATE") return;
		this.payload = payload;
		if (payload.connected) this.lastContact = Date.now();
		this.render();
	},

	view () {
		const p = this.payload;
		return HjemmealarmView.computeView(p.alarm, p.kilde, p.connected, this.lastContact, Date.now(), this.config);
	},

	render () {
		if (this.payload.connected) this.lastContact = Date.now();
		const v = this.view();
		const cornerKey = `${v.corner.cls}|${v.corner.icon}|${v.corner.text}`;
		if (cornerKey !== this.lastCorner) {
			this.lastCorner = cornerKey;
			this.updateDom(0);
		}
		this.renderOverlay(v.overlay);
	},

	getDom () {
		const v = this.view();
		const el = document.createElement("div");
		el.className = `hja-corner ${v.corner.cls}`;
		// Font Awesome følger med MagicMirror. Emoji vises som firkanter på Pi-en (mangler emoji-font).
		if (v.corner.icon) {
			const i = document.createElement("i");
			i.className = `fa-solid fa-${v.corner.icon} hja-icon`;
			el.appendChild(i);
		}
		el.appendChild(document.createTextNode(v.corner.text));
		return el;
	},

	// Fullskjermlaget ligger direkte i <body>, over alle regionene. De andre modulene skjules ikke.
	renderOverlay (o) {
		if (!o) {
			if (this.overlayEl) {
				this.overlayEl.remove();
				this.overlayEl = null;
			}
			return;
		}
		if (!this.overlayEl) {
			this.overlayEl = document.createElement("div");
			this.overlayEl.innerHTML =
				"<div class=\"hja-title\"></div><div class=\"hja-count\"></div><div class=\"hja-sub\"></div>";
			document.body.appendChild(this.overlayEl);
		}
		this.overlayEl.className = `hja-overlay ${o.cls}`;
		this.overlayEl.querySelector(".hja-title").textContent = o.title;
		this.overlayEl.querySelector(".hja-count").textContent = o.countdown;
		this.overlayEl.querySelector(".hja-sub").textContent = o.subtitle;
	}
});
