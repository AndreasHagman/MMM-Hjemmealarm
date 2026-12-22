"use strict";

/*
 * MMM-Hjemmealarm node_helper
 * Holder én WebSocket-tilkobling til Home Assistant og abonnerer på alarmsentralen og dørnavnet.
 * Bruker den innebygde WebSocket-klienten i Node 22+, så modulen har ingen npm-avhengigheter.
 * Tokenet logges aldri.
 */
const NodeHelper = require("node_helper");
const Log = require("logger");

module.exports = NodeHelper.create({
	start () {
		this.config = null;
		this.ws = null;
		this.msgId = 1;
		this.entities = {}; // entity_id -> { s, a, lc }
		this.connected = false;
		this.reconnectTimer = null;
		this.pingTimer = null;
	},

	socketNotificationReceived (notification, payload) {
		if (notification !== "HJA_CONFIG") return;
		const first = this.config === null;
		this.config = payload;
		if (first) {
			this.connect();
		} else {
			this.push(); // ny klient (f.eks. omlasting av siden): send det vi har
		}
	},

	token () {
		return this.config.token || process.env.HA_TOKEN || "";
	},

	connect () {
		clearTimeout(this.reconnectTimer);
		if (!this.token()) {
			Log.error("MMM-Hjemmealarm: mangler token (config.token)");
			return;
		}
		const url = this.config.haUrl.replace(/^http/, "ws").replace(/\/$/, "") + "/api/websocket";
		Log.info(`MMM-Hjemmealarm: kobler til ${url}`);
		let ws;
		try {
			ws = new WebSocket(url);
		} catch (e) {
			Log.error(`MMM-Hjemmealarm: kunne ikke åpne WebSocket: ${e.message}`);
			this.scheduleReconnect();
			return;
		}
		this.ws = ws;

		ws.addEventListener("message", (ev) => {
			let msg;
			try {
				msg = JSON.parse(ev.data);
			} catch {
				return;
			}
			this.onMessage(msg);
		});
		ws.addEventListener("close", () => {
			if (this.ws !== ws) return;
			this.setConnected(false);
			Log.warn("MMM-Hjemmealarm: forbindelsen til HA ble brutt");
			this.scheduleReconnect();
		});
		ws.addEventListener("error", (e) => {
			Log.warn(`MMM-Hjemmealarm: WebSocket-feil: ${e.message || "ukjent"}`);
		});
	},

	scheduleReconnect () {
		clearTimeout(this.reconnectTimer);
		clearInterval(this.pingTimer);
		this.reconnectTimer = setTimeout(() => this.connect(), (this.config.reconnectInterval || 10) * 1000);
	},

	send (obj) {
		if (this.ws && this.ws.readyState === WebSocket.OPEN) {
			this.ws.send(JSON.stringify(obj));
		}
	},

	onMessage (msg) {
		switch (msg.type) {
			case "auth_required":
				this.send({ type: "auth", access_token: this.token() });
				break;
			case "auth_ok":
				Log.info("MMM-Hjemmealarm: innlogget i HA");
				this.entities = {};
				this.send({
					id: this.msgId++,
					type: "subscribe_entities",
					entity_ids: [this.config.alarmEntity, this.config.sourceEntity]
				});
				this.startPing();
				this.setConnected(true);
				break;
			case "auth_invalid":
				Log.error("MMM-Hjemmealarm: HA avviste tokenet");
				this.ws.close();
				break;
			case "event":
				this.applyEvent(msg.event || {});
				break;
			case "pong":
				this.lastPong = Date.now();
				break;
			case "result":
				if (msg.success === false) {
					Log.error(`MMM-Hjemmealarm: HA-feil: ${JSON.stringify(msg.error)}`);
				}
				break;
		}
	},

	// subscribe_entities sender komprimerte tilstander: a = nye, c = endringer, r = fjernet
	applyEvent (ev) {
		if (ev.a) {
			for (const [id, st] of Object.entries(ev.a)) {
				this.entities[id] = { s: st.s, a: st.a || {}, lc: st.lc };
			}
		}
		if (ev.c) {
			for (const [id, diff] of Object.entries(ev.c)) {
				const cur = this.entities[id] || { s: undefined, a: {}, lc: undefined };
				const plus = diff["+"] || {};
				if (plus.s !== undefined) cur.s = plus.s;
				if (plus.a) cur.a = Object.assign({}, cur.a, plus.a);
				if (plus.lc !== undefined) cur.lc = plus.lc; // HA sender lc når tilstanden endres
				const minus = diff["-"];
				if (minus && minus.a) for (const k of minus.a) delete cur.a[k];
				this.entities[id] = cur;
			}
		}
		if (ev.r) for (const id of ev.r) delete this.entities[id];
		this.push();
	},

	startPing () {
		clearInterval(this.pingTimer);
		this.lastPong = Date.now();
		this.pingTimer = setInterval(() => {
			if (Date.now() - this.lastPong > 45000) {
				Log.warn("MMM-Hjemmealarm: ingen svar fra HA, kobler til på nytt");
				try {
					this.ws.close();
				} catch {}
				return;
			}
			this.send({ id: this.msgId++, type: "ping" });
		}, 15000);
	},

	setConnected (v) {
		this.connected = v;
		this.push();
	},

	push () {
		if (!this.config) return;
		const al = this.entities[this.config.alarmEntity];
		const src = this.entities[this.config.sourceEntity];
		this.sendSocketNotification("HJA_STATE", {
			connected: this.connected,
			alarm: al ? { state: al.s, attributes: al.a, lastChanged: al.lc } : null,
			kilde: src ? src.s : ""
		});
	}
});
