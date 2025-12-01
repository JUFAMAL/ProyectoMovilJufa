// Configuración de Firebase
const firebaseConfig = {
    apiKey: "AIzaSyATie10r0XuAQxBPi4QjomCsrbeSbS4bvA",
    authDomain: "mapbox-252a7.firebaseapp.com",
    projectId: "mapbox-252a7",
    storageBucket: "mapbox-252a7.firebasestorage.app",
    messagingSenderId: "95570646317",
    appId: "1:95570646317:web:8729446613185491a4afa4",
    measurementId: "G-DBYVBBBNZF"
  };

// Inicializar Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// Configuración de MapBox
mapboxgl.accessToken = 'pk.eyJ1IjoiYXJ6bm9lIiwiYSI6ImNtZnN0amtreTBnODgya29mdjRseWk2Y3IifQ.jZS9TBpkEZ7EJ1dH2ZO0-A';

// ========== VARIABLES GLOBALES ==========
let map;
let marker;
let currentUser = null;
let unsubscribeLocation = null;
let geofences = [];

// Variables para herramientas
let isCreatingGeofence = false;
let isMeasuringDistance = false;
let currentGeofenceType = null;
let geofencePoints = [];
let geofenceMarkers = [];
let geofenceCircle = null;
let centerSelected = false;

// Variables para medición de distancia
let distanceMarker = null;
let distanceLine = null;
let currentUserLocation = null;

// ========== INICIALIZACIÓN ==========
function initApp() {
    console.log('Inicializando aplicación...');
    initMap();
    setupAuthListeners();
    setupEventListeners();
    updateStatusIndicator(false);
}

function initMap() {
    console.log('Inicializando mapa...');

    try {
        map = new mapboxgl.Map({
            container: 'map',
            style: 'mapbox://styles/mapbox/streets-v12',
            center: [-68.1389385, -16.4960175],
            zoom: 14,
            // Añadir estas opciones para evitar errores
            antialias: false,
            attributionControl: false,
            fog: false // Deshabilitar fog para evitar el error
        });

        // Manejar errores del mapa
        map.on('error', (e) => {
            console.error('Error del mapa:', e);
            if (e.error && e.error.message.includes('fog')) {
                console.log('Error de fog ignorado, continuando...');
                return;
            }
        });

        // Añadir controles básicos
        map.addControl(new mapboxgl.NavigationControl());

        const geolocateControl = new mapboxgl.GeolocateControl({
            positionOptions: {
                enableHighAccuracy: true
            },
            trackUserLocation: true,
            showUserLocation: true
        });
        map.addControl(geolocateControl);

        // Crear marcador inicial
        marker = new mapboxgl.Marker({
            color: '#FF0000',
            scale: 1.5,
            draggable: false
        })
        .setLngLat([-68.1389385, -16.4960175])
        .addTo(map);

        map.on('load', () => {
            console.log('Mapa cargado correctamente');
            map.resize();
            addCustomControls();
            loadGeofences();
        });

        // Event listener para clicks en el mapa
        map.on('click', (e) => {
            if (isCreatingGeofence && !centerSelected) {
                handleGeofenceClick(e.lngLat);
            } else if (isMeasuringDistance) {
                handleDistanceMeasurementClick(e.lngLat);
            }
        });

    } catch (error) {
        console.error('Error inicializando mapa:', error);
        showError('Error al cargar el mapa: ' + error.message);
    }
}

function createInitialMarker() {
    marker = new mapboxgl.Marker({
        color: '#FF0000',
        scale: 1.5,
        draggable: false
    })
    .setLngLat([-68.1389385, -16.4960175])
    .addTo(map);

    // Event listener para clicks en el mapa - CON VERIFICACIÓN
    if (map) {
        map.on('click', (e) => {
            if (isCreatingGeofence && !centerSelected) {
                handleGeofenceClick(e.lngLat);
            } else if (isMeasuringDistance) {
                handleDistanceMeasurementClick(e.lngLat);
            }
        });
    }
}

function addCustomControls() {
    // Crear contenedor para controles
    const controlsContainer = document.createElement('div');
       controlsContainer.className = 'mapboxgl-ctrl mapboxgl-ctrl-group custom-controls';
       controlsContainer.style.cssText = `
           background: linear-gradient(135deg, var(--dark-blue) 0%, var(--medium-blue) 100%);
           padding: 15px;
           border-radius: 12px;
           box-shadow: 0 4px 20px rgba(12, 43, 78, 0.4);
           min-width: 220px;
           max-width: 280px;
           border: 1px solid var(--light-blue);
           color: var(--light-gray);
       `;

       controlsContainer.innerHTML = `
           <h4 style="margin: 0 0 15px 0; font-size: 16px; color: var(--pale-gray); font-weight: 600; text-align: center; padding-bottom: 10px; border-bottom: 1px solid var(--light-blue);">
               Herramientas
           </h4>
           <button id="createGeofenceBtn" style="margin: 8px 0; padding: 12px; width: 100%; background: var(--light-blue); color: var(--light-gray); border: 1px solid var(--light-blue); border-radius: 8px; cursor: pointer; font-weight: 500; transition: all 0.3s ease;">
               Crear Geocerca
           </button>
           <button id="confirmGeofenceBtn" style="margin: 8px 0; padding: 12px; width: 100%; background: var(--medium-blue); color: var(--light-gray); border: 1px solid var(--light-blue); border-radius: 8px; cursor: pointer; font-weight: 500; transition: all 0.3s ease; display: none;">
               Confirmar Centro
           </button>
           <button id="setRadiusBtn" style="margin: 8px 0; padding: 12px; width: 100%; background: var(--dark-blue); color: var(--light-gray); border: 1px solid var(--light-blue); border-radius: 8px; cursor: pointer; font-weight: 500; transition: all 0.3s ease; display: none;">
               Ingresar Radio
           </button>
           <button id="measureDistanceBtn" style="margin: 8px 0; padding: 12px; width: 100%; background: var(--light-blue); color: var(--light-gray); border: 1px solid var(--light-blue); border-radius: 8px; cursor: pointer; font-weight: 500; transition: all 0.3s ease;">
               Medir Distancia
           </button>
           <button id="clearAllBtn" style="margin: 8px 0; padding: 12px; width: 100%; background: rgba(244, 67, 54, 0.8); color: var(--light-gray); border: 1px solid rgba(244, 67, 54, 0.5); border-radius: 8px; cursor: pointer; font-weight: 500; transition: all 0.3s ease;">
               Limpiar Todo
           </button>
           <div id="distanceResult" style="margin-top: 15px; padding: 12px; background: rgba(29, 84, 108, 0.3); border-radius: 8px; font-size: 12px; display: none; border-left: 3px solid var(--light-blue); color: var(--light-gray); border: 1px solid var(--light-blue);">
               <strong style="color: var(--pale-gray);">Información de Distancia</strong><br>
               <span id="distanceValue" style="color: var(--light-gray);">Distancia: 0 metros</span><br>
               <span id="timeValue" style="color: var(--light-gray);">Tiempo estimado: 0 minutos</span>
           </div>
       `;

    // Añadir controles al mapa
    map.addControl({
        onAdd: function() {
            return controlsContainer;
        },
        onRemove: function() {
            controlsContainer.remove();
        }
    }, 'top-right');

    // Event listeners para los botones
    document.getElementById('createGeofenceBtn').addEventListener('click', startGeofenceCreation);
    document.getElementById('confirmGeofenceBtn').addEventListener('click', confirmCenterSelection);
    document.getElementById('setRadiusBtn').addEventListener('click', showRadiusInputModal);
    document.getElementById('measureDistanceBtn').addEventListener('click', startDistanceMeasurement);
    document.getElementById('clearAllBtn').addEventListener('click', clearAllTools);
}

// ========== SISTEMA DE GEOCERCAS ==========
function startGeofenceCreation() {
    if (!currentUser) {
        showError('Debes iniciar sesión para crear geocercas');
        return;
    }

    if (isMeasuringDistance) {
        stopDistanceMeasurement();
    }

    isCreatingGeofence = true;
    currentGeofenceType = 'circular';
    geofencePoints = [];
    geofenceMarkers = [];
    centerSelected = false;

    // Deshabilitar interacciones del mapa
    disableMapInteractions();

    // Actualizar UI
    document.getElementById('createGeofenceBtn').style.background = '#ff9800';
    document.getElementById('createGeofenceBtn').textContent = 'Seleccionando Centro...';
    document.getElementById('confirmGeofenceBtn').style.display = 'block';
    document.getElementById('setRadiusBtn').style.display = 'none';

    showTemporaryAlert('Modo creación de geocerca activado. Haz click para establecer el centro y luego confirma.');
}

function handleGeofenceClick(lngLat) {
    if (!isCreatingGeofence || centerSelected) return;

    // Limpiar marcadores anteriores si existen
    geofenceMarkers.forEach(marker => marker.remove());
    geofenceMarkers = [];
    geofencePoints = [];

    // Agregar nuevo punto como centro
    geofencePoints.push(lngLat);

    // Crear marcador del centro
    const centerMarker = new mapboxgl.Marker({
        color: '#4CAF50',
        draggable: true
    })
    .setLngLat(lngLat)
    .setPopup(new mapboxgl.Popup().setHTML(`
        <strong>Centro de la Geocerca</strong><br>
        ${lngLat.lat.toFixed(6)}, ${lngLat.lng.toFixed(6)}<br>
        <em>Arrastra para ajustar la posición</em>
    `))
    .addTo(map);

    // Actualizar posición cuando se arrastra el marcador
    centerMarker.on('dragend', () => {
        const newLngLat = centerMarker.getLngLat();
        geofencePoints[0] = newLngLat;
        updateCenterMarkerPopup(centerMarker, newLngLat);
    });

    geofenceMarkers.push(centerMarker);

    showTemporaryAlert('Centro establecido. Puedes arrastrar el marcador para ajustar la posición o hacer click en "Confirmar Centro" para continuar.');
}

function updateCenterMarkerPopup(marker, lngLat) {
    marker.getPopup().setHTML(`
        <strong>Centro de la Geocerca</strong><br>
        ${lngLat.lat.toFixed(6)}, ${lngLat.lng.toFixed(6)}<br>
        <em>Arrastra para ajustar la posición</em>
    `);
}

function confirmCenterSelection() {
    if (geofencePoints.length === 0) {
        showError('Primero debes seleccionar un centro para la geocerca');
        return;
    }

    centerSelected = true;

    // Actualizar UI
    document.getElementById('createGeofenceBtn').style.background = '#9C27B0';
    document.getElementById('createGeofenceBtn').textContent = 'Centro Confirmado';
    document.getElementById('confirmGeofenceBtn').style.display = 'none';
    document.getElementById('setRadiusBtn').style.display = 'block';

    showTemporaryAlert('Centro confirmado. Ahora haz click en "Ingresar Radio" para definir el tamaño de la geocerca.');
}

function showRadiusInputModal() {
    if (geofencePoints.length === 0) {
        showError('Primero debes seleccionar y confirmar un centro');
        return;
    }

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0,0,0,0.5);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 1000;
    `;

    modal.innerHTML = `
        <div style="background: white; padding: 25px; border-radius: 10px; max-width: 400px; width: 90%; box-shadow: 0 4px 20px rgba(0,0,0,0.15);">
            <h3 style="margin-top: 0; color: #333; text-align: center; border-bottom: 2px solid #4CAF50; padding-bottom: 10px;">
                Configurar Radio de la Geocerca
            </h3>

            <div style="margin-bottom: 20px;">
                <label style="display: block; margin-bottom: 8px; font-weight: bold; color: #555;">Radio en metros:</label>
                <input type="number" id="radiusInput" placeholder="Ej: 100" min="10" max="10000"
                       style="width: 100%; padding: 12px; border: 2px solid #ddd; border-radius: 6px; font-size: 16px; transition: border-color 0.3s;"
                       onfocus="this.style.borderColor='#4CAF50'"
                       onblur="this.style.borderColor='#ddd'">
                <div style="margin-top: 8px; font-size: 12px; color: #666;">
                    <strong>Rango permitido:</strong> 10 - 10,000 metros
                </div>
            </div>

            <div style="background: #f8f9fa; padding: 15px; border-radius: 6px; margin-bottom: 20px; border-left: 4px solid #4CAF50;">
                <p style="margin: 0 0 8px 0; font-size: 14px; font-weight: bold;">Referencias de distancia:</p>
                <ul style="margin: 0; padding-left: 20px; font-size: 12px; color: #555;">
                    <li>50m: Aproximadamente una cancha de baloncesto</li>
                    <li>100m: Aproximadamente una cancha de fútbol</li>
                    <li>500m: 5-7 minutos caminando</li>
                    <li>1000m: 10-15 minutos caminando</li>
                </ul>
            </div>

            <div style="display: flex; gap: 12px; justify-content: flex-end;">
                <button onclick="closeRadiusModal()"
                        style="padding: 10px 20px; background: #6c757d; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold; transition: background-color 0.3s;">
                    Cancelar
                </button>
                <button onclick="createGeofenceWithRadius()"
                        style="padding: 10px 20px; background: #4CAF50; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold; transition: background-color 0.3s;">
                    Crear Geocerca
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // Enfocar el input automáticamente
    setTimeout(() => {
        const radiusInput = document.getElementById('radiusInput');
        if (radiusInput) {
            radiusInput.focus();
        }
    }, 100);
}

function closeRadiusModal() {
    const modal = document.querySelector('.modal-overlay');
    if (modal) {
        modal.remove();
    }
}

function createGeofenceWithRadius() {
    const radiusInput = document.getElementById('radiusInput');
    const radius = parseFloat(radiusInput.value);

    if (!radius || isNaN(radius)) {
        showError('Por favor ingresa un valor válido para el radio');
        return;
    }

    if (radius < 10) {
        showError('El radio debe ser de al menos 10 metros');
        return;
    }

    if (radius > 10000) {
        showError('El radio no puede ser mayor a 10,000 metros');
        return;
    }

    if (geofencePoints.length === 0) {
        showError('No se encontró el centro de la geocerca');
        return;
    }

    const center = geofencePoints[0];

    // Cerrar el modal del radio
    closeRadiusModal();

    // Crear círculo de geocerca
    createGeofenceCircle(center, radius);

    // Mostrar confirmación final
    showGeofenceConfirmation(center, radius);
}

function createGeofenceCircle(center, radius) {
    // Limpiar círculo anterior si existe
    if (geofenceCircle) {
        if (map.getSource('geofence-circle')) {
            map.removeLayer('geofence-circle-fill');
            map.removeLayer('geofence-circle-border');
            map.removeSource('geofence-circle');
        }
    }

    // Usar Turf.js para crear el círculo
    const circle = turf.circle([center.lng, center.lat], radius / 1000, {
        steps: 64,
        units: 'kilometers'
    });

    // Añadir al mapa
    map.addSource('geofence-circle', {
        type: 'geojson',
        data: circle
    });

    map.addLayer({
        id: 'geofence-circle-fill',
        type: 'fill',
        source: 'geofence-circle',
        paint: {
            'fill-color': '#4CAF50',
            'fill-opacity': 0.3
        }
    });

    map.addLayer({
        id: 'geofence-circle-border',
        type: 'line',
        source: 'geofence-circle',
        paint: {
            'line-color': '#4CAF50',
            'line-width': 3
        }
    });

    geofenceCircle = circle;
}

function showGeofenceConfirmation(center, radius) {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0,0,0,0.5);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 1000;
    `;

    modal.innerHTML = `
        <div style="background: white; padding: 25px; border-radius: 10px; max-width: 450px; width: 90%; box-shadow: 0 4px 20px rgba(0,0,0,0.15);">
            <h3 style="margin-top: 0; color: #333; text-align: center; border-bottom: 2px solid #4CAF50; padding-bottom: 10px;">
                Confirmar Geocerca
            </h3>

            <div style="margin-bottom: 20px;">
                <label style="display: block; margin-bottom: 8px; font-weight: bold; color: #555;">Nombre de la geocerca:</label>
                <input type="text" id="geofenceName" placeholder="Ej: Zona de Trabajo, Casa, Área Segura"
                       style="width: 100%; padding: 12px; border: 2px solid #ddd; border-radius: 6px; font-size: 16px; transition: border-color 0.3s;"
                       onfocus="this.style.borderColor='#4CAF50'"
                       onblur="this.style.borderColor='#ddd'">
            </div>

            <div style="margin-bottom: 20px;">
                <label style="display: block; margin-bottom: 8px; font-weight: bold; color: #555;">Descripción (opcional):</label>
                <textarea id="geofenceDescription" placeholder="Ej: Área de trabajo principal, Zona residencial..."
                         style="width: 100%; padding: 12px; border: 2px solid #ddd; border-radius: 6px; height: 80px; font-size: 14px; transition: border-color 0.3s;"
                         onfocus="this.style.borderColor='#4CAF50'"
                         onblur="this.style.borderColor='#ddd'"></textarea>
            </div>

            <div style="background: #f8f9fa; padding: 15px; border-radius: 6px; margin-bottom: 20px; border-left: 4px solid #2196F3;">
                <p style="margin: 0 0 8px 0; font-size: 14px; font-weight: bold;">Detalles de la geocerca:</p>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 13px;">
                    <div><strong>Centro:</strong></div>
                    <div>${center.lat.toFixed(6)}, ${center.lng.toFixed(6)}</div>
                    <div><strong>Radio:</strong></div>
                    <div>${radius.toFixed(2)} metros</div>
                    <div><strong>Diámetro:</strong></div>
                    <div>${(radius * 2).toFixed(2)} metros</div>
                    <div><strong>Área aproximada:</strong></div>
                    <div>${(Math.PI * radius * radius).toFixed(0)} m²</div>
                </div>
            </div>

            <div style="display: flex; gap: 12px; justify-content: flex-end;">
                <button onclick="cancelGeofenceFinal()"
                        style="padding: 10px 20px; background: #f44336; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold; transition: background-color 0.3s;">
                    Cancelar
                </button>
                <button onclick="saveGeofenceFinal(${radius})"
                        style="padding: 10px 20px; background: #4CAF50; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold; transition: background-color 0.3s;">
                    Crear Geocerca
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // Enfocar el input del nombre automáticamente
    setTimeout(() => {
        const nameInput = document.getElementById('geofenceName');
        if (nameInput) {
            nameInput.focus();
        }
    }, 100);
}

function saveGeofenceFinal(radius) {
    const modal = document.querySelector('.modal-overlay');
    const nombre = document.getElementById('geofenceName').value;
    const descripcion = document.getElementById('geofenceDescription').value;

    if (!nombre) {
        showError('El nombre de la geocerca es obligatorio');
        return;
    }

    if (geofencePoints.length === 0) {
        showError('No se encontró el centro de la geocerca');
        return;
    }

    const center = geofencePoints[0];

    // Crear el círculo en el mapa inmediatamente
    createGeofenceCircle(center, radius);

    // Guardar en Firebase
    saveGeofenceToFirebase({
        nombre: nombre,
        descripcion: descripcion || '',
        tipo: 'circular',
        centro: {
            lat: center.lat,
            lng: center.lng
        },
        radio: radius,
        usuarioId: currentUser.uid,
        fechaCreacion: new Date(),
        activa: true
    });

    if (modal) {
        modal.remove();
    }
}

function saveGeofenceToFirebase(geofenceData) {
    db.collection('geocercas').add(geofenceData)
        .then((docRef) => {
            showTemporaryAlert('✅ Geocerca creada exitosamente');
            resetGeofenceCreation();
            loadGeofences(); // Recargar geocercas para incluir la nueva

            // Iniciar monitoreo de esta geocerca
            startGeofenceMonitoring(geofenceData);
        })
        .catch(error => {
            showError('Error al crear geocerca: ' + error.message);
            resetGeofenceCreation();
        });
}

function resetGeofenceCreation() {
    isCreatingGeofence = false;
    currentGeofenceType = null;
    geofencePoints = [];
    centerSelected = false;

    // Restaurar interacciones del mapa
    restoreMapInteractions();

    // Actualizar UI
    document.getElementById('createGeofenceBtn').style.background = '#4CAF50';
    document.getElementById('createGeofenceBtn').textContent = 'Crear Geocerca';
    document.getElementById('confirmGeofenceBtn').style.display = 'none';
    document.getElementById('setRadiusBtn').style.display = 'none';
}

function cancelGeofenceFinal() {
    const modal = document.querySelector('.modal-overlay');
    if (modal) {
        modal.remove();
    }
    cancelGeofenceCreation();
}

function cancelGeofenceCreation() {
    // Limpiar marcadores temporales
    geofenceMarkers.forEach(marker => marker.remove());
    geofenceMarkers = [];

    // Limpiar círculo temporal
    if (geofenceCircle && map.getSource('geofence-circle')) {
        map.removeLayer('geofence-circle-fill');
        map.removeLayer('geofence-circle-border');
        map.removeSource('geofence-circle');
        geofenceCircle = null;
    }

    resetGeofenceCreation();
    showTemporaryAlert('Creación de geocerca cancelada');
}

// ========== SISTEMA DE MONITOREO DE GEOCERCAS ==========
let geofenceMonitoringInterval = null;
let monitoredGeofences = [];

function startGeofenceMonitoring(geofence) {
    // Agregar a la lista de geocercas monitoreadas
    if (!monitoredGeofences.find(g => g.id === geofence.id)) {
        monitoredGeofences.push({
            id: geofence.id || 'temp-' + Date.now(),
            ...geofence
        });
    }

    // Iniciar intervalo de monitoreo si no está activo
    if (!geofenceMonitoringInterval) {
        geofenceMonitoringInterval = setInterval(checkGeofenceViolations, 5000); // Verificar cada 5 segundos
    }
}

function checkGeofenceViolations() {
    if (!currentUserLocation || monitoredGeofences.length === 0) return;

    monitoredGeofences.forEach(geofence => {
        if (geofence.tipo === 'circular') {
            const distance = calculateDistance(
                currentUserLocation.lat,
                currentUserLocation.lng,
                geofence.centro.lat,
                geofence.centro.lng
            );

            // Si la distancia es mayor al radio, el usuario está fuera de la geocerca
            if (distance > geofence.radio) {
                showGeofenceAlert(geofence, distance);
            }
        }
    });
}

function showGeofenceAlert(geofence, distance) {
    // Evitar alertas duplicadas
    const alertKey = `geofence-alert-${geofence.id}`;
    if (sessionStorage.getItem(alertKey)) return;

    // Marcar como alerta mostrada
    sessionStorage.setItem(alertKey, 'true');

    // Remover después de 30 segundos para permitir nueva alerta
    setTimeout(() => {
        sessionStorage.removeItem(alertKey);
    }, 30000);

    // Crear alerta visual
    const alertDiv = document.createElement('div');
    alertDiv.className = 'geofence-alert';
    alertDiv.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: #f44336;
        color: white;
        padding: 20px 30px;
        border-radius: 10px;
        z-index: 10000;
        font-size: 16px;
        font-weight: bold;
        text-align: center;
        box-shadow: 0 4px 20px rgba(244, 67, 54, 0.5);
        border: 3px solid #ff7961;
        max-width: 400px;
        animation: alertPulse 0.5s ease-in-out;
    `;

    alertDiv.innerHTML = `
        <div style="margin-bottom: 10px;">
            <span style="font-size: 24px;">⚠️</span>
        </div>
        <div style="margin-bottom: 15px;">
            <strong>ALERTA DE GEOCERCA</strong>
        </div>
        <div style="margin-bottom: 10px; font-size: 14px;">
            Has salido de la zona: <strong>"${geofence.nombre}"</strong>
        </div>
        <div style="font-size: 13px; opacity: 0.9;">
            Distancia actual: ${distance.toFixed(0)} metros
        </div>
        <button onclick="this.parentElement.remove()"
                style="margin-top: 15px; padding: 8px 16px; background: white; color: #f44336; border: none; border-radius: 5px; cursor: pointer; font-weight: bold;">
            Entendido
        </button>
    `;

    // Añadir estilos de animación
    const style = document.createElement('style');
    style.textContent = `
        @keyframes alertPulse {
            0% { transform: translate(-50%, -50%) scale(0.8); opacity: 0; }
            70% { transform: translate(-50%, -50%) scale(1.05); opacity: 1; }
            100% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
        }
    `;
    document.head.appendChild(style);

    document.body.appendChild(alertDiv);

    // Reproducir sonido de alerta si está disponible
    playAlertSound();

    // Auto-remover después de 10 segundos
    setTimeout(() => {
        if (document.body.contains(alertDiv)) {
            alertDiv.remove();
        }
    }, 10000);
}

function playAlertSound() {
    // Crear un sonido de alerta simple
    try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
        oscillator.frequency.setValueAtTime(600, audioContext.currentTime + 0.1);
        oscillator.frequency.setValueAtTime(800, audioContext.currentTime + 0.2);

        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);

        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.3);
    } catch (error) {
        console.log('No se pudo reproducir sonido de alerta:', error);
    }
}

// Cargar geocercas existentes al iniciar sesión
function loadAndMonitorExistingGeofences() {
    if (!currentUser) return;

    db.collection('geocercas')
        .where('usuarioId', '==', currentUser.uid)
        .where('activa', '==', true)
        .get()
        .then(querySnapshot => {
            querySnapshot.forEach(doc => {
                const geofence = {
                    id: doc.id,
                    ...doc.data()
                };
                startGeofenceMonitoring(geofence);
            });
        })
        .catch(error => {
            console.error('Error cargando geocercas para monitoreo:', error);
        });
}

// ========== SISTEMA DE MEDICIÓN DE DISTANCIA ==========
function startDistanceMeasurement() {
    if (!currentUserLocation) {
        showError('No hay ubicación actual disponible. Espera a que se cargue tu ubicación.');
        return;
    }

    if (isCreatingGeofence) {
        cancelGeofenceCreation();
    }

    isMeasuringDistance = true;

    // Deshabilitar interacciones del mapa
    disableMapInteractions();

    // Actualizar UI
    document.getElementById('measureDistanceBtn').style.background = '#ff9800';
    document.getElementById('measureDistanceBtn').textContent = 'Selecciona destino';
    document.getElementById('distanceResult').style.display = 'block';

    showTemporaryAlert('Modo medición activado. Haz click en el mapa para seleccionar el punto de destino.');
}

function handleDistanceMeasurementClick(lngLat) {
    if (!isMeasuringDistance || !currentUserLocation) return;

    // Limpiar medición anterior
    if (distanceMarker) {
        distanceMarker.remove();
    }
    if (distanceLine && map.getSource('distance-line')) {
        map.removeLayer('distance-line');
        map.removeSource('distance-line');
    }

    // Crear marcador en el punto de destino
    distanceMarker = new mapboxgl.Marker({
        color: '#2196F3'
    })
    .setLngLat(lngLat)
    .setPopup(new mapboxgl.Popup().setHTML(`
        <strong>Punto de Destino</strong><br>
        ${lngLat.lat.toFixed(6)}, ${lngLat.lng.toFixed(6)}
    `))
    .addTo(map);

    // Crear línea entre ubicación actual y destino
    const lineCoordinates = [
        [currentUserLocation.lng, currentUserLocation.lat],
        [lngLat.lng, lngLat.lat]
    ];

    map.addSource('distance-line', {
        type: 'geojson',
        data: {
            type: 'Feature',
            geometry: {
                type: 'LineString',
                coordinates: lineCoordinates
            }
        }
    });

    map.addLayer({
        id: 'distance-line',
        type: 'line',
        source: 'distance-line',
        paint: {
            'line-color': '#2196F3',
            'line-width': 3,
            'line-dasharray': [2, 1]
        }
    });

    // Calcular y mostrar distancia
    const distance = calculateDistance(
        currentUserLocation.lat, currentUserLocation.lng,
        lngLat.lat, lngLat.lng
    );

    const time = calculateEstimatedTime(distance);

    updateDistanceDisplay(distance, time);

    showTemporaryAlert(`Distancia calculada: ${distance.toFixed(2)} metros. Tiempo estimado: ${time.walking} min caminando`);

    // Terminar medición después de un punto
    stopDistanceMeasurement();
}

function calculateEstimatedTime(distance) {
    // Velocidades promedio en km/h
    const walkingSpeed = 5; // 5 km/h
    const drivingSpeed = 40; // 40 km/h

    // Convertir distancia a kilómetros
    const distanceKm = distance / 1000;

    // Calcular tiempo en horas y convertir a minutos
    const walkingTime = (distanceKm / walkingSpeed) * 60;
    const drivingTime = (distanceKm / drivingSpeed) * 60;

    // Devolver ambos tiempos
    return {
        walking: Math.round(walkingTime),
        driving: Math.round(drivingTime)
    };
}

function updateDistanceDisplay(distance, time) {
    const distanceValue = document.getElementById('distanceValue');
    const timeValue = document.getElementById('timeValue');

    distanceValue.textContent = `Distancia: ${distance.toFixed(2)} metros (${(distance / 1000).toFixed(2)} km)`;
    timeValue.textContent = `Tiempo estimado: Caminando ${time.walking} min | En auto ${time.driving} min`;
}

function stopDistanceMeasurement() {
    isMeasuringDistance = false;

    // Restaurar interacciones del mapa
    restoreMapInteractions();

    // Actualizar UI
    document.getElementById('measureDistanceBtn').style.background = '#2196F3';
    document.getElementById('measureDistanceBtn').textContent = 'Medir Distancia';
}

// ========== FUNCIONES AUXILIARES ==========
function disableMapInteractions() {
    map.scrollZoom.disable();
    map.boxZoom.disable();
    map.dragRotate.disable();
    map.dragPan.disable();
    map.keyboard.disable();
    map.doubleClickZoom.disable();
}

function restoreMapInteractions() {
    map.scrollZoom.enable();
    map.boxZoom.enable();
    map.dragRotate.enable();
    map.dragPan.enable();
    map.keyboard.enable();
    map.doubleClickZoom.enable();
}

function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Radio de la Tierra en metros
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    return Math.round(distance * 100) / 100;
}

function clearAllTools() {
    // Limpiar medición de distancia
    if (isMeasuringDistance) {
        stopDistanceMeasurement();
    }

    // Limpiar creación de geocercas
    if (isCreatingGeofence) {
        cancelGeofenceCreation();
    }

    // Limpiar elementos de medición
    if (distanceMarker) {
        distanceMarker.remove();
        distanceMarker = null;
    }

    if (distanceLine && map.getSource('distance-line')) {
        map.removeLayer('distance-line');
        map.removeSource('distance-line');
        distanceLine = null;
    }

    // Ocultar resultado de distancia - CON VERIFICACIÓN
    const distanceResult = document.getElementById('distanceResult');
    if (distanceResult) {
        distanceResult.style.display = 'none';
    }

    showTemporaryAlert('Todas las herramientas limpiadas');
}

function showTemporaryAlert(message) {
    // Limpiar alertas anteriores
    const existingAlerts = document.querySelectorAll('.temporary-alert');
    existingAlerts.forEach(alert => alert.remove());

    const alertDiv = document.createElement('div');
    alertDiv.className = 'temporary-alert';
    alertDiv.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: #333;
        color: white;
        padding: 12px 20px;
        border-radius: 5px;
        z-index: 2000;
        font-size: 14px;
        max-width: 80%;
        text-align: center;
        box-shadow: 0 2px 10px rgba(0,0,0,0.3);
    `;
    alertDiv.textContent = message;
    document.body.appendChild(alertDiv);

    setTimeout(() => {
        if (document.body.contains(alertDiv)) {
            document.body.removeChild(alertDiv);
        }
    }, 4000);
}

// ========== GESTIÓN DE GEOCERCAS EXISTENTES ==========
function loadGeofences() {
    if (!currentUser) return;

    db.collection('geocercas')
        .where('usuarioId', '==', currentUser.uid)
        .get()
        .then(querySnapshot => {
            geofences = [];
            querySnapshot.forEach(doc => {
                geofences.push({
                    id: doc.id,
                    ...doc.data()
                });
            });
            renderGeofencesOnMap();
        })
        .catch(error => {
            console.error('Error cargando geocercas:', error);
        });
}

function renderGeofencesOnMap() {
    // Limpiar geocercas anteriores
    geofences.forEach(geofence => {
        const sourceId = `geofence-${geofence.id}`;
        if (map.getSource(sourceId)) {
            map.removeLayer(`${sourceId}-fill`);
            map.removeLayer(`${sourceId}-border`);
            map.removeSource(sourceId);
        }
    });

    // Renderizar nuevas geocercas
    geofences.forEach(geofence => {
        if (geofence.tipo === 'circular') {
            renderCircularGeofence(geofence);
        }
    });
}

function renderCircularGeofence(geofence) {
    const sourceId = `geofence-${geofence.id}`;

    const circle = turf.circle(
        [geofence.centro.lng, geofence.centro.lat],
        geofence.radio / 1000,
        { steps: 64, units: 'kilometers' }
    );

    map.addSource(sourceId, {
        type: 'geojson',
        data: circle
    });

    map.addLayer({
        id: `${sourceId}-fill`,
        type: 'fill',
        source: sourceId,
        paint: {
            'fill-color': '#4CAF50',
            'fill-opacity': 0.2
        }
    });

    map.addLayer({
        id: `${sourceId}-border`,
        type: 'line',
        source: sourceId,
        paint: {
            'line-color': '#4CAF50',
            'line-width': 2
        }
    });

    // Añadir marcador en el centro
    const centerMarker = new mapboxgl.Marker({
        color: '#4CAF50'
    })
    .setLngLat([geofence.centro.lng, geofence.centro.lat])
    .setPopup(new mapboxgl.Popup().setHTML(`
        <div>
            <h4>${geofence.nombre}</h4>
            <p><strong>Tipo:</strong> ${geofence.tipo}</p>
            <p><strong>Radio:</strong> ${geofence.radio} metros</p>
            <p><strong>Descripción:</strong> ${geofence.descripcion || 'Sin descripción'}</p>
            <button onclick="deleteGeofence('${geofence.id}')"
                    style="background: #f44336; color: white; border: none; padding: 5px 10px; border-radius: 3px; cursor: pointer; margin-top: 5px;">
                Eliminar
            </button>
        </div>
    `))
    .addTo(map);
}

function deleteGeofence(geofenceId) {
    if (confirm('¿Estás seguro de que quieres eliminar esta geocerca?')) {
        db.collection('geocercas').doc(geofenceId).delete()
            .then(() => {
                showTemporaryAlert('Geocerca eliminada');
                loadGeofences();
            })
            .catch(error => {
                showError('Error eliminando geocerca: ' + error.message);
            });
    }
}

function clearGeofencesFromMap() {
    // Limpiar todas las geocercas del mapa
    geofences.forEach(geofence => {
        const sourceId = `geofence-${geofence.id}`;
        if (map.getSource(sourceId)) {
            map.removeLayer(`${sourceId}-fill`);
            map.removeLayer(`${sourceId}-border`);
            map.removeSource(sourceId);
        }
    });

    // Limpiar círculo temporal
    if (geofenceCircle && map.getSource('geofence-circle')) {
        map.removeLayer('geofence-circle-fill');
        map.removeLayer('geofence-circle-border');
        map.removeSource('geofence-circle');
        geofenceCircle = null;
    }

    geofences = [];
}

// ========== SISTEMA DE AUTENTICACIÓN Y UBICACIÓN ==========
function setupAuthListeners() {
    auth.onAuthStateChanged(user => {
        console.log('Estado de autenticación cambiado:', user);
        if (user) {
            // Usuario autenticado
            currentUser = user;
            document.getElementById('user-email').textContent = user.email;
            document.getElementById('auth-toggle').textContent = 'Cerrar Sesión';
            updateStatusIndicator(true);
            loadUserLocation(user.uid);
            loadGeofences();
            loadAndMonitorExistingGeofences(); // ← AÑADIR ESTA LÍNEA
        } else {
            // Usuario no autenticado
            currentUser = null;
            currentUserLocation = null;
            document.getElementById('user-email').textContent = 'No autenticado';
            document.getElementById('last-update').textContent = '--:--:--';
            document.getElementById('current-location').textContent = 'Inicia sesión para ver tu ubicación';
            document.getElementById('auth-toggle').textContent = 'Iniciar Sesión';
            updateStatusIndicator(false);

            // Detener monitoreo
            if (geofenceMonitoringInterval) {
                clearInterval(geofenceMonitoringInterval);
                geofenceMonitoringInterval = null;
            }
            monitoredGeofences = [];

            if (unsubscribeLocation) {
                unsubscribeLocation();
                unsubscribeLocation = null;
            }
            resetMarkerToDefault();

            // Limpiar herramientas
            clearAllTools();
        }
    });
}

function resetMarkerToDefault() {
    if (marker) {
        marker.setLngLat([-68.1389385, -16.4960175]);
        // Solo establecer popup si el marcador existe
        if (marker.getPopup()) {
            marker.getPopup().setHTML('<h3>Ubicación por Defecto</h3><p>Esperando autenticación...</p>');
        }
    }
}

function setupEventListeners() {
    document.getElementById('auth-toggle').addEventListener('click', () => {
        const authForm = document.getElementById('auth-form');
        if (currentUser) {
            auth.signOut();
        } else {
            authForm.style.display = authForm.style.display === 'block' ? 'none' : 'block';
            hideError();
            if (authForm.style.display === 'block') {
                setTimeout(() => {
                    authForm.scrollTop = 0;
                }, 100);
            }
        }
    });

    document.getElementById('cancel-auth').addEventListener('click', () => {
        document.getElementById('auth-form').style.display = 'none';
        clearAuthForm();
        hideError();
    });

    document.getElementById('login-button').addEventListener('click', () => {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        loginUser(email, password);
    });

    document.getElementById('password').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            loginUser(email, password);
        }
    });
}

function loginUser(email, password) {
    if (!validateForm(email, password)) return;
    showLoading();

    auth.signInWithEmailAndPassword(email, password)
        .then((userCredential) => {
            console.log('Usuario autenticado:', userCredential.user);
            document.getElementById('auth-form').style.display = 'none';
            clearAuthForm();
            hideError();
            hideLoading();
        })
        .catch(error => {
            hideLoading();
            console.error('Código de error:', error.code);
            console.error('Mensaje de error:', error.message);

            if (error.code === 'auth/invalid-login-credentials') {
                showError('Email o contraseña incorrectos. Verifica tus credenciales.');
            } else {
                showError('Error al iniciar sesión: ' + getAuthErrorMessage(error));
            }
        });
}

function validateForm(email, password) {
    if (!email || !password) {
        showError('Por favor, completa todos los campos');
        return false;
    }
    if (password.length < 6) {
        showError('La contraseña debe tener al menos 6 caracteres');
        return false;
    }
    if (!isValidEmail(email)) {
        showError('Por favor, ingresa un email válido');
        return false;
    }
    return true;
}

function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

function loadUserLocation(userId) {
    console.log('Cargando ubicación para usuario:', userId);

    unsubscribeLocation = db.collection('ubicaciones_tiempo_real')
        .doc(userId)
        .onSnapshot((doc) => {
            if (doc.exists) {
                const userData = doc.data();
                console.log('Datos recibidos de Android:', userData);
                document.getElementById('last-update').textContent =
                    formatTimestamp(userData.ultimaActualizacion) || 'No disponible';

                if (userData.ubicacion) {
                    processAndUpdateLocation(userData);
                } else {
                    console.log('No hay datos de ubicación en el documento');
                    document.getElementById('current-location').textContent =
                        'Esperando datos de ubicación...';
                }
            } else {
                console.log('No se encontraron datos para el usuario:', userId);
                document.getElementById('current-location').textContent =
                    'No hay datos de ubicación disponibles.';
                loadUserLocationFallback(userId);
            }
        }, (error) => {
            console.error('Error al cargar ubicación:', error);
            showError('Error al cargar la ubicación: ' + error.message);
            loadUserLocationFallback(userId);
        });
}

function processAndUpdateLocation(userData) {
    let lat, lng;

    try {
        if (userData.ubicacion.latitude !== undefined && userData.ubicacion.longitude !== undefined) {
            lat = userData.ubicacion.latitude;
            lng = userData.ubicacion.longitude;
        } else if (typeof userData.ubicacion.lat === 'number' && typeof userData.ubicacion.lng === 'number') {
            lat = userData.ubicacion.lat;
            lng = userData.ubicacion.lng;
        } else if (Array.isArray(userData.ubicacion)) {
            if (Math.abs(userData.ubicacion[0]) > 90) {
                lng = userData.ubicacion[0];
                lat = userData.ubicacion[1];
            } else {
                lat = userData.ubicacion[0];
                lng = userData.ubicacion[1];
            }
        } else {
            console.warn('Formato de ubicación no reconocido:', userData.ubicacion);
            lat = -16.4960175;
            lng = -68.1389385;
        }

        console.log('Coordenadas procesadas - Lat:', lat, 'Lng:', lng);

        if (isValidCoordinate(lat, lng)) {
            // Guardar ubicación actual para medición de distancia
            currentUserLocation = { lat: lat, lng: lng };
            updateMapWithLocation(lat, lng, userData);
        } else {
            console.warn('Coordenadas inválidas:', lat, lng);
            document.getElementById('current-location').textContent =
                'Coordenadas inválidas recibidas';
        }
    } catch (error) {
        console.error('Error procesando ubicación:', error);
        document.getElementById('current-location').textContent =
            'Error procesando ubicación';
    }
}

function updateMapWithLocation(lat, lng, userData) {
    if (!marker) {
        console.error('Marcador no inicializado');
        return;
    }

    marker.setLngLat([lng, lat]);

    // Solo actualizar popup si existe
    let popup = marker.getPopup();
    if (!popup) {
        popup = new mapboxgl.Popup();
        marker.setPopup(popup);
    }

    popup.setHTML(`
        <h3>Ubicación Actual</h3>
        <p><strong>Lat:</strong> ${lat.toFixed(6)}</p>
        <p><strong>Lng:</strong> ${lng.toFixed(6)}</p>
        <p><strong>Usuario:</strong> ${userData.nombre || userData.email || 'Desconocido'}</p>
        <p><strong>Actualizado:</strong> ${formatTimestamp(userData.ultimaActualizacion)}</p>
    `);

    if (!popup.isOpen()) {
        marker.togglePopup();
    }

    map.flyTo({
        center: [lng, lat],
        zoom: 16,
        essential: true,
        speed: 1.2,
        curve: 1,
        easing: (t) => t
    });

    document.getElementById('current-location').textContent =
        `Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)}`;

    document.getElementById('last-update').textContent =
        formatTimestamp(userData.ultimaActualizacion) || 'Ahora';

    updateUserInfo(userData);

    console.log(`✅ Ubicación actualizada en mapa: ${lat}, ${lng}`);
}

function loadUserLocationFallback(userId) {
    console.log('Intentando cargar desde ubicaciones_actuales...');

    db.collection('ubicaciones_actuales')
        .doc(userId)
        .get()
        .then((doc) => {
            if (doc.exists) {
                const userData = doc.data();
                console.log('Datos encontrados en ubicaciones_actuales:', userData);

                if (userData.latitud && userData.longitud) {
                    const lat = userData.latitud;
                    const lng = userData.longitud;

                    console.log('Coordenadas desde ubicaciones_actuales:', lat, lng);

                    if (isValidCoordinate(lat, lng)) {
                        currentUserLocation = { lat: lat, lng: lng };
                        updateMapWithLocation(lat, lng, userData);
                        document.getElementById('current-location').textContent =
                            `Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)} (Fallback)`;
                    }
                }
            }
        })
        .catch((error) => {
            console.error('Error al cargar ubicación fallback:', error);
        });
}

function isValidCoordinate(lat, lng) {
    return lat >= -90 && lat <= 90 &&
           lng >= -180 && lng <= 180 &&
           !isNaN(lat) && !isNaN(lng) &&
           lat !== 0 && lng !== 0;
}

function updateUserInfo(userData) {
    const userInfoDiv = document.getElementById('user-info');

    if (!userInfoDiv) {
        console.warn('Elemento user-info no encontrado en el DOM');
        return;
    }

    let userInfoHTML = `
        <div class="user-detail">
            <strong>Email:</strong> ${userData.email || 'No disponible'}
        </div>
        <div class="user-detail">
            <strong>Nombre:</strong> ${userData.nombre || 'No disponible'}
        </div>
        <div class="user-detail">
            <strong>Tipo Usuario:</strong> ${userData.tipoUsuario || 'No disponible'}
        </div>
        <div class="user-detail">
            <strong>Última Actualización:</strong> ${formatTimestamp(userData.ultimaActualizacion)}
        </div>
    `;

    userInfoDiv.innerHTML = userInfoHTML;
}

function formatTimestamp(timestamp) {
    if (!timestamp) return 'No disponible';

    let date;

    try {
        if (timestamp.seconds) {
            date = new Date(timestamp.seconds * 1000);
        } else if (typeof timestamp === 'string') {
            return timestamp;
        } else {
            date = new Date(timestamp);
        }

        if (isNaN(date.getTime())) {
            return 'Fecha inválida';
        }

        const options = {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
            timeZoneName: 'short'
        };

        return date.toLocaleString('es-ES', options);
    } catch (error) {
        console.error('Error formateando timestamp:', error, timestamp);
        return 'Error al formatear fecha';
    }
}

function getAuthErrorMessage(error) {
    switch (error.code) {
        case 'auth/invalid-email':
            return 'El formato del email no es válido.';
        case 'auth/user-disabled':
            return 'Esta cuenta ha sido deshabilitada.';
        case 'auth/user-not-found':
            return 'No existe una cuenta con este email.';
        case 'auth/wrong-password':
            return 'La contraseña es incorrecta.';
        case 'auth/too-many-requests':
            return 'Demasiados intentos fallidos. Intenta más tarde.';
        default:
            return error.message;
    }
}

function updateStatusIndicator(isOnline) {
    const indicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');

    if (isOnline) {
        indicator.className = 'status-indicator status-online';
        statusText.textContent = 'Conectado';
    } else {
        indicator.className = 'status-indicator status-offline';
        statusText.textContent = 'Desconectado';
    }
}

function clearAuthForm() {
    document.getElementById('email').value = '';
    document.getElementById('password').value = '';
}

function showError(message) {
    const errorElement = document.getElementById('error-message');
    errorElement.textContent = message;
    errorElement.style.display = 'block';

    setTimeout(() => {
        errorElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 100);
}

function hideError() {
    document.getElementById('error-message').style.display = 'none';
}

function showLoading() {
    const loginButton = document.getElementById('login-button');
    const loginText = document.getElementById('login-text');
    const spinner = document.getElementById('login-spinner');

    loginButton.disabled = true;
    loginText.style.display = 'none';
    spinner.style.display = 'block';
}

function hideLoading() {
    const loginButton = document.getElementById('login-button');
    const loginText = document.getElementById('login-text');
    const spinner = document.getElementById('login-spinner');

    loginButton.disabled = false;
    loginText.style.display = 'block';
    spinner.style.display = 'none';
}

// Inicializar la aplicación cuando se carga la página
document.addEventListener('DOMContentLoaded', function() {
    initApp();
});