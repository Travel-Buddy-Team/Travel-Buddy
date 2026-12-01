# main entry point for application

from flask import Blueprint, render_template
import logging

logger = logging.getLogger(__name__)

home = Blueprint("home", __name__, url_prefix="/")

@home.route("/")
def index():
    return render_template("core/index.html")

@home.route("/route")
def route():
    return render_template("core/route.html")

@home.route("/globe")
def globe():
    return render_template("globe/globe.html")

@home.route("/map", endpoint="map")
def map_():
    return render_template("core/map.html")

@home.route("/globe_panel")
def globe_panel():
    return render_template("globe/globe_panel.html")

@home.route("/about")
def about():
    return render_template("core/about.html")

@home.route("/trip")
def trip():
    return render_template("core/trip.html")

@home.route("/legend", endpoint="legend")
def legend():
    return render_template("globe/legend.html")
