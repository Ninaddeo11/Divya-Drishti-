WEIGHTS = dict(
    curve=0.35,
    gradient=0.10,
    road=0.10,
    exposure=0.15,
    blackspot=0.20,
    environment=0.10,
)
AMBER, RED = 30, 55
BANK, DRY, WET, FLOOR, MARGIN = 0.05, 0.30, 0.15, 20, 0.95
PROFILES = {"Car": 1, "Bus": 0.82, "Heavy": 0.75, "Two-wheeler": 0.9}
REACTION, BRAKING, BUFFER = 2.5, 2.5, 20
SCENARIOS = ["Dry day", "Wet day", "Dry night", "Wet night"]
