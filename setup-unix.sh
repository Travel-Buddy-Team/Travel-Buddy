echo "Installing Travel-Buddy"
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &> /dev/null && pwd)
OWD=$(pwd)
cd $SCRIPT_DIR

VENV_DIR="$SCRIPT_DIR/.venv"
echo $VENV_DIR
if [ -d $VENV_DIR ]; then
  echo "Deleting old venv."
  rm -rf ./venv
fi

echo "Creating new venv."
python3 -m venv .venv
source .venv/bin/activate

echo "Installing requirements."
python -m pip install -e .
cd $OWD

echo "Downloading Data."
python "$SCRIPT_DIR/src/TravelBuddy/utils/data_fetch.py"

echo "Making arcs"
python "$SCRIPT_DIR/src/TravelBuddy/utils/make_arcs.py"

echo "Building schedules"
python "$SCRIPT_DIR/src/TravelBuddy/utils/make_schedules.py"

echo "Building world routes"
python "$SCRIPT_DIR/src/TravelBuddy/utils/make_world_routes.py"

echo "Setup Complete"

