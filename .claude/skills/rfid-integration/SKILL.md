---
name: rfid-integration
description: "RFID card and reader integration for school attendance: device identity, event ingestion, offline buffering, deduplication, security and privacy. Use when planning or building anything about cards, readers, gates or tap events."
---

# RFID integration

No hardware has been chosen. Do not assume a protocol, SDK or price: read the vendor's documentation and test a sample unit first.

## Questions before design

- Card type and frequency (125 kHz, 13.56 MHz), and existing cards at schools.
- Reader type: USB keyboard-emulating, network reader pushing HTTP or MQTT, or Wiegand/RS-485 readers behind a controller or gateway.
- Power and network reliability at the gate; offline duration to survive.
- What a tap means: arrival, departure, class presence, canteen.

## Trust model

- A card UID is an identifier, not a secret. Many cards can be cloned. Never use a UID alone for payments or access to personal data.
- Each reader or gateway is registered to exactly one school with its own revocable credential. The server derives the school from the device credential, never from the payload.
- TLS for all device traffic. No personal data on the card or sent back to the reader beyond what the display needs.

## Ingestion

- Event fields: device ID, device event sequence or ID, card UID, device timestamp. Server adds receive time and school.
- Idempotent: unique on `(school_id, device_id, device_event_id)`. Retries are normal.
- Store raw events append-only; derive attendance in the worker. Corrections are separate audited records.
- Devices buffer offline and replay in order. Handle late, out-of-order and clock-skewed events; sync device clocks.
- Debounce repeated taps within an agreed window.
- Unknown, lost or revoked cards are recorded and flagged, not silently dropped.
- Acknowledge quickly; keep slow work (notifying guardians) behind the outbox.
- Rate limit per device and alert on silent or flooding devices.

## Cards

Lifecycle: issued, active, lost, revoked, reassigned. Keep assignment history with validity periods so old taps stay attributed correctly. Provide a manual attendance fallback.

## Testing

Build a device simulator before buying in volume. Test duplicates, replay after outage, wrong-school credentials, revoked device and the morning peak (see `performance-load-testing`).
