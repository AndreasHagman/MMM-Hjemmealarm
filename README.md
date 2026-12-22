# MMM-Hjemmealarm

Viser hjemmealarmen (`alarm_control_panel`, manual) fra Home Assistant på MagicMirror²:

- en diskret status i hjørnet: «Alarm av», «Alarm på» eller «Nattalarm på»
- en nedtelling over hele skjermen mens alarmen aktiveres («Forlat hjemmet» eller «Nattalarm aktiveres»)
- en nedtelling over hele skjermen når en dør åpnes og alarmen kan slås av (`pending`), med navnet på døra
- et rødt, blinkende «ALARMEN GÅR» som står til alarmen slås av
- en advarsel hvis modulen har mistet kontakten med HA i mer enn 30 s

Fullskjermlaget legges i `<body>` over alle regionene. Andre moduler skjules ikke.
Modulen bruker den innebygde WebSocket-klienten i Node 22+ og har ingen npm-avhengigheter.

## Installering

```bash
cd ~/MagicMirror/modules
git clone https://github.com/AndreasHagman/MMM-Hjemmealarm.git
```

## Config

```js
{
	module: "MMM-Hjemmealarm",
	position: "top_right",
	config: {
		haUrl: "http://10.0.0.24",
		token: "<long-lived token for HA-brukeren magicmirror>",
		// Valgfritt. Standardverdiene skal være de samme som i HA-pakken alarm.yaml:
		armingTimes: { armed_away: 60, armed_night: 10 },
		delayTimes: { armed_away: 30, armed_night: 30 },
		disarmHint: "Trykk av-knappen på BILRESA"
	}
}
```

Bruk en egen HA-bruker uten admin til tokenet. Modulen leser bare tilstander.

## Test

```bash
npm test
```
