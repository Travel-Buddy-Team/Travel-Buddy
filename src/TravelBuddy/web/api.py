from TravelBuddy.web.data import (
    all_routes,
    delay_profile,
    flight_paths,
    leg_band,
    miss_probability,
    route,
    schedule,
)
from flask import Blueprint, jsonify, request

api = Blueprint("api", __name__, url_prefix="/api/")

# min connection time at a hub. 55min layover doesn't factor walking time 
# miss probability so the number reflects the cushion a traveller actually has
MIN_CONNECTION_MINUTES = 30


def _clock(minutes):
    # mins since midnight -> HH:MM, wrapping past midnight
    m = minutes % (24 * 60)
    return f"{m // 60:02d}:{m % 60:02d}"


def _minutes(clock):
    # HH:MM mins since midnight
    h, m = (int(x) for x in clock.split(":"))
    return h * 60 + m

@api.route("routes/")
def api_routes():
    return jsonify(all_routes()), 200

@api.route("routes/<route_name>")
def api_route(route_name: str):
    routes_data = route(route_name)

    if not routes_data:
        return jsonify({"error": "unknown route"}), 404

    return jsonify(routes_data), 200

@api.route("paths")
def api_paths():
    return jsonify(flight_paths())

@api.route("delays/<route_name>")
def api_delays(route_name: str):
    # arrival and dep delay percentiles in min. neg is early
    prof = delay_profile(route_name)
    if not prof:
        return jsonify({"error": "unknown route"}), 404
    return jsonify(prof), 200


@api.route("schedules/<route_name>")
def api_schedules(route_name: str):
    # real scheduled departs from BTS. feeds depart dropdown
    sched = schedule(route_name)
    if not sched:
        return jsonify({"error": "unknown route"}), 404
    return jsonify(sched), 200


@api.route("connection")
def api_connection():
    # connection risk for two leg itinerary
    # GET /api/connection?from=LAX&via=DEN&to=ORD&dep=05:00
    # dep is optional. w/o first scheduled depart is used
    origin = (request.args.get("from") or "").upper()
    via = (request.args.get("via") or "").upper()
    dest = (request.args.get("to") or "").upper()
    if not (origin and via and dest):
        return jsonify({"error": "from, via and to are required"}), 400

    inbound, outbound = f"{origin}-{via}", f"{via}-{dest}"
    in_sched, out_sched = schedule(inbound), schedule(outbound)
    if not in_sched:
        return jsonify({"error": f"no schedule for {inbound}"}), 404
    if not out_sched:
        return jsonify({"error": f"no schedule for {outbound}"}), 404

    wanted = request.args.get("dep")
    if wanted:
        first = next((s for s in in_sched if s["dep"] == wanted), None)
        if not first:
            return jsonify({"error": f"no {inbound} departure at {wanted}"}), 404
    else:
        first = in_sched[0]

    # connecting flight is first one that leaves far enough after inbound lands to be physically makeable
    arrives = _minutes(first["arr"])

    # layover the traveller gives us wins over the one we infer. they know their own itinerary, we are only guessing at the next departure
    given = request.args.get("layover", type=int)
    if given:
        target = arrives + given
        nearest = min(out_sched, key=lambda s: abs(_minutes(s["dep"]) - target))
        second = {
            **nearest,
            "dep": _clock(target),
            "arr": _clock(target + nearest["block"]),
        }
    else:
        # Otherwise the first onward flight that is physically makeable.
        second = next(
            (
                s
                for s in out_sched
                if _minutes(s["dep"]) - arrives >= MIN_CONNECTION_MINUTES
            ),
            None,
        )
    if not second:
        return jsonify({"error": f"no onward {outbound} flight the same day"}), 404

    scheduled = _minutes(second["dep"]) - arrives
    usable = scheduled - MIN_CONNECTION_MINUTES

    return (
        jsonify(
            {
                "legs": [
                    leg_band(inbound, first["dep"], first["arr"]),
                    leg_band(outbound, second["dep"], second["arr"]),
                ],
                "connection": {
                    "airport": via,
                    "layoverSource": "given" if given else "scheduled",
                    "scheduledMinutes": scheduled,
                    "usableMinutes": usable,
                    "minConnectionMinutes": MIN_CONNECTION_MINUTES,
                    "missProbability": miss_probability(inbound, usable),
                },
            }
        ),
        200,
    )