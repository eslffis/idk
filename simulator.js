(() => {
  const statusEl = document.getElementById("status");
  const speedEl = document.getElementById("speedValue");
  const gearEl = document.getElementById("gearValue");
  const headingEl = document.getElementById("headingValue");
  const throttleEl = document.getElementById("throttleValue");
  const followCameraEl = document.getElementById("followCamera");
  const config = window.DRIVING_SIM_CONFIG || {};

  function setStatus(message, ok = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("ok", ok);
  }

  function injectApiKey() {
    const script = document.getElementById("googleMapsScript");
    if (!script) return;

    const key = config.googleMapsApiKey?.trim();
    if (!key) {
      setStatus("Missing API key. Set DRIVING_SIM_CONFIG.googleMapsApiKey in config.js.");
      return;
    }

    script.src = script.src.replace("__API_KEY__", encodeURIComponent(key));
  }

  injectApiKey();

  const keys = new Set();
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", " ", "r"].includes(key)) {
      event.preventDefault();
      keys.add(key);
    }
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.key.toLowerCase());
  });

  const carState = {
    speedKph: 0,
    headingDeg: 0,
    throttle: 0,
    latLng: config.startPosition || { lat: 37.7749, lng: -122.4194 },
  };

  let map;
  let carMarker;
  let trail;
  let animationId;
  let lastTick;

  function metersPerSecond(kph) {
    return kph / 3.6;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function resetVehicle() {
    carState.speedKph = 0;
    carState.headingDeg = 0;
    carState.throttle = 0;
    carState.latLng = { ...(config.startPosition || { lat: 37.7749, lng: -122.4194 }) };
    trail.setPath([carState.latLng]);
    carMarker.setPosition(carState.latLng);
    carMarker.setIcon(buildCarIcon(carState.headingDeg));
    map.panTo(carState.latLng);
  }

  function buildCarIcon(rotationDeg) {
    return {
      path: "M -1,2 L -1,-2 L 1,-2 L 1,2 z",
      fillColor: "#50b8ff",
      fillOpacity: 1,
      strokeColor: "#ffffff",
      strokeWeight: 0.5,
      rotation: rotationDeg,
      scale: 4,
      anchor: new google.maps.Point(0, 0),
    };
  }

  function updateHud() {
    speedEl.textContent = `${Math.abs(carState.speedKph).toFixed(0)} km/h`;
    headingEl.textContent = `${((carState.headingDeg % 360) + 360).toFixed(0)}°`;
    throttleEl.textContent = `${Math.abs(carState.throttle * 100).toFixed(0)}%`;

    if (Math.abs(carState.speedKph) < 0.5) {
      gearEl.textContent = "N";
    } else {
      gearEl.textContent = carState.speedKph >= 0 ? "D" : "R";
    }
  }

  function physicsStep(deltaSeconds) {
    const accelerating = keys.has("w");
    const braking = keys.has("s");
    const handbrake = keys.has(" ");

    const maxForward = config.maxForwardSpeedKph ?? 160;
    const maxReverse = config.maxReverseSpeedKph ?? 30;
    const accel = config.accelerationKphPerSecond ?? 18;
    const brake = config.brakingKphPerSecond ?? 32;
    const drag = config.dragKphPerSecond ?? 7;

    if (accelerating && !braking) {
      carState.throttle = clamp(carState.throttle + 2.2 * deltaSeconds, 0, 1);
    } else if (braking && !accelerating) {
      carState.throttle = clamp(carState.throttle - 3.2 * deltaSeconds, -1, 0);
    } else {
      carState.throttle = clamp(carState.throttle * (1 - 3 * deltaSeconds), -1, 1);
    }

    const targetAccel = carState.throttle >= 0 ? accel : brake;
    carState.speedKph += carState.throttle * targetAccel * deltaSeconds;

    const dragDirection = Math.sign(carState.speedKph);
    carState.speedKph -= dragDirection * drag * deltaSeconds;

    if (handbrake) {
      carState.speedKph *= Math.max(0, 1 - 8 * deltaSeconds);
    }

    carState.speedKph = clamp(carState.speedKph, -maxReverse, maxForward);
    if (Math.abs(carState.speedKph) < 0.05) carState.speedKph = 0;

    const steerInput = Number(keys.has("d")) - Number(keys.has("a"));
    const speedFactor = clamp(Math.abs(carState.speedKph) / maxForward, 0.1, 1);
    const baseTurnRate = config.turnRateDegAtTopSpeed ?? 28;
    const turnRate = baseTurnRate / speedFactor;

    if (steerInput !== 0 && carState.speedKph !== 0) {
      const reverseMultiplier = carState.speedKph > 0 ? 1 : -1;
      carState.headingDeg += steerInput * reverseMultiplier * turnRate * deltaSeconds;
    }

    const distanceMeters = metersPerSecond(carState.speedKph) * deltaSeconds;
    if (distanceMeters !== 0) {
      carState.latLng = google.maps.geometry.spherical.computeOffset(
        carState.latLng,
        distanceMeters,
        carState.headingDeg
      );
    }

    if (keys.has("r")) {
      resetVehicle();
    }
  }

  function tick(ts) {
    if (!lastTick) lastTick = ts;
    const deltaSeconds = clamp((ts - lastTick) / 1000, 0, 0.033);
    lastTick = ts;

    physicsStep(deltaSeconds);
    carMarker.setPosition(carState.latLng);
    carMarker.setIcon(buildCarIcon(carState.headingDeg));

    const path = trail.getPath();
    const prev = path.getAt(path.getLength() - 1);
    const metersSinceLast = prev
      ? google.maps.geometry.spherical.computeDistanceBetween(prev, carState.latLng)
      : 999;

    if (metersSinceLast > 4) {
      path.push(carState.latLng);
      if (path.getLength() > 1200) path.removeAt(0);
    }

    if (followCameraEl.checked) {
      map.panTo(carState.latLng);
      map.setHeading(carState.headingDeg);
      map.setTilt(45);
      map.setZoom(19);
    }

    updateHud();
    animationId = requestAnimationFrame(tick);
  }

  window.initSimulator = () => {
    if (!window.google || !google.maps) {
      setStatus("Google Maps failed to load. Check your key and billing settings.");
      return;
    }

    map = new google.maps.Map(document.getElementById("map"), {
      center: carState.latLng,
      zoom: 18,
      mapTypeId: "roadmap",
      heading: 0,
      tilt: 45,
      disableDefaultUI: true,
      gestureHandling: "greedy",
      mapId: "DEMO_MAP_ID",
    });

    carMarker = new google.maps.Marker({
      position: carState.latLng,
      map,
      title: "Vehicle",
      icon: buildCarIcon(0),
      zIndex: 50,
    });

    trail = new google.maps.Polyline({
      path: [carState.latLng],
      map,
      geodesic: true,
      strokeColor: "#7bc8ff",
      strokeOpacity: 0.75,
      strokeWeight: 3,
      zIndex: 20,
    });

    setStatus("Simulator loaded. Drive with WASD + Space.", true);
    cancelAnimationFrame(animationId);
    lastTick = undefined;
    animationId = requestAnimationFrame(tick);
  };
})();
