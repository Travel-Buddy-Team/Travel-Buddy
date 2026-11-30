"""
Main entry point for the application
"""

from flask import Blueprint, render_template, request
import logging

from TravelBuddy.web.data import all_airports

logger = logging.getLogger(__name__)

home = Blueprint("home", __name__, url_prefix="/")


@home.route("/")
def index():
    return render_template("core/index.html", context={
        "airports": all_airports()
    })


@home.route("/route", methods=["POST"])
def route():
    to_airport_code = request.form.get("toAirportCode")
    from_airport_code = request.form.get("fromAirportCode")
    flight_date = request.form.get("flightDate")
    via = request.form.get("via")
    layover_minutes = request.form.get("layoverMinutes")

    flight = {
        "toAirportCode": to_airport_code,
        "fromAirportCode": from_airport_code,
        "flightDate": flight_date,
        "via": via,
        "layover_minutes": layover_minutes
    }
    print(f"{to_airport_code=} {from_airport_code=} {flight_date=} {via=} {layover_minutes=}")
    return render_template("core/route.html", flight=flight)


@home.route("/globe")
def globe():
    return render_template("globe/globe.html")


@home.route("/map", endpoint="map")
def map_():
    return render_template("core/map.html")

@home.route("/globe_panel")
def globe_panel():
    return render_template("globe/globe_panel.html")
    