 💧 AquaMonitor — API REST & Dashboard de Monitoreo Comunitario

Sistema integral para la recolección, almacenamiento y visualización en tiempo real e histórica de datos telemétricos de sensores comunitarios (**altura/nivel, presión, caudal, temperatura y estado de extractor**). 

Desarrollado con **Node.js**, **Express**, **TypeScript**, **Firebase Firestore** y un **Dashboard Web interactivo (AquaMonitor)**.

---

## 📋 Tabla de Contenidos

- [🛠️ Tecnologías](#️-tecnologías)
- [📁 Estructura del Proyecto](#-estructura-del-proyecto)
- [⚙️ Configuración e Instalación](#️-configuración-e-instalación)
- [🚀 Ejecución](#-ejecución)
- [📊 Dashboard Web (AquaMonitor)](#-dashboard-web-aquamonitor)
- [📌 Documentación de la API REST](#-documentación-de-la-api-rest)
- [🗄️ Estructura de Firestore](#️-estructura-de-firestore)
- [📐 Decisiones de Arquitectura y Diseño](#-decisiones-de-arquitectura-y-diseño)
- [👤 Autor](#-autor)

---

## 🛠️ Tecnologías

| Tecnología | Versión / Tipo | Descripción |
|---|---|---|
| **Node.js** | `>= 18` | Entorno de ejecución de JavaScript en el servidor |
| **TypeScript** | `^5.4.5` | Lenguaje de programación con tipado estático |
| **Express** | `^4.22.2` | Framework HTTP para la API REST |
| **Firebase Admin SDK** | `^13.10.0` | Conexión y gestión de base de datos NoSQL Firestore |
| **dotenv** | `^17.4.2` | Gestión de variables de entorno |
| **Chart.js** | `^4.4.9` | Librería para renderizado de gráficas en el dashboard web |
| **tsx / nodemon** | `^3.1.14` | Herramientas de ejecución y recarga en desarrollo |

---

## 📁 Estructura del Proyecto

```
Proyecto_Comunitarias/
├── public/                            # Archivos estáticos del Dashboard Web
│   ├── app.js                         # Lógica del cliente, Chart.js, filtros y refresco
│   ├── index.html                     # Interfaz visual del Dashboard AquaMonitor
│   └── styles.css                     # Sistema de estilos Vanilla CSS (Diseño EPA Dark)
├── src/
│   ├── config/
│   │   └── firebasebase.config.ts     # Inicialización del SDK de Firebase Admin
│   ├── controllers/
│   │   └── Input.Controller.ts        # Validaciones HTTP y manejo de peticiones
│   ├── routes/
│   │   └── Input.routes.ts            # Definición de rutas API Express (/api/*)
│   ├── service/
│   │   └── Input.service.ts           # Lógica de negocio y consultas a Firestore
│   ├── app.ts                         # Configuración del servidor Express y middlewares
│   └── index.ts                       # Punto de entrada y arranque del servidor HTTP
├── .env                               # Variables de entorno (Sensible - ignorado por git)
├── .gitignore                         # Reglas de exclusión para Git
├── DECISIONES_ARQUITECTURA.md         # Registro detallado de decisiones técnicas y de diseño
├── package.json                       # Lista de dependencias y scripts del proyecto
├── tsconfig.json                      # Configuración del compilador de TypeScript
└── README.md                          # Documentación principal del proyecto
```

---

## ⚙️ Configuración e Instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/IsmaelYumi/Proyecto_Comunitarias.git
cd Proyecto_Comunitarias
```

### 2. Instalar dependencias

```bash
npm install
```

### 3. Configurar variables de entorno

Crea un archivo `.env` en la raíz del proyecto con tus credenciales de Firebase Service Account y puerto de ejecución:

```env
PORT=3000

# Firebase Credentials
FIREBASE_PROJECT_ID=tu-project-id
FIREBASE_CLIENT_EMAIL=tu-client-email@proyecto.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nTU_CLAVE_PRIVADA_AQUI\n-----END PRIVATE KEY-----\n"
```

> ⚠️ **Seguridad:** El archivo `.env` está en `.gitignore` y jamás debe ser subido a repositorios públicos.

---

## 🚀 Ejecución

### Modo Desarrollo (con autorecarga)

```bash
npm run dev
```

### Modo Producción (Compilación e inicio)

```bash
npm run build
npm start
```

El servidor estará escuchando en: `http://localhost:3000`

---

## 📊 Dashboard Web (AquaMonitor)

Al iniciar el servidor y acceder a `http://localhost:3000`, Express sirve automáticamente el Dashboard Web interactivo ubicado en `public/`.

### Características Principales:
- 📈 **Vista Principal (Dashboard):** Tarjetas de métricas en tiempo real (**Última Altura, Presión, Caudal, Temperatura y Estado de Extractor**), total de registros y tiempo transcurrido desde la última lectura.
- 📉 **Gráficas en Tiempo Real:** 4 gráficas dinámicas impulsadas por **Chart.js** con refresco automático en segundo plano (cada 30 segundos).
- 📜 **Vista Histórica:** Tabla detallada de lecturas con ordenación cronológica y badges contextuales.
- 🔍 **Filtros Avanzados:** Presets rápidos (`Hoy`, `Ayer`, `7 días`, `30 días`, `Todos`) y filtro por rango de fechas personalizable (`Desde` - `Hasta`).
- 📥 **Exportación CSV:** Descarga rápida de los datos telemétricos filtrados a formato `.csv`.
- 🔄 **Resiliencia de Red:** Indicador visual de estado de conexión, modal emergente de reintento automático y banners de notificación de errores.

---

## 📌 Documentación de la API REST

Base URL: `/api`

### 📦 1. Registrar Carga Telemétrica Completa

#### `POST /api/registro`
Registra una lectura simultánea de los 5 sensores en la colección `Registros`.

**Headers:**
`Content-Type: application/json`

**Body (JSON):**
```json
{
  "altura": 75.5,
  "presion": 120.2,
  "caudal": 14.8,
  "temperatura": 22.4,
  "estadoExtractor": 1
}
```

*Valores esperados:*
- `altura` *(number)*: Nivel/altura del agua (cm / m).
- `presion` *(number)*: Presión en tubería (PSI / kPa).
- `caudal` *(number)*: Flujo de agua (L/min).
- `temperatura` *(number)*: Temperatura del sistema (°C).
- `estadoExtractor` *(number)*: `0` = Apagado, `1` = Encendido.

**Respuesta Exitosa `201 Created`:**
```json
{
  "ok": true,
  "message": "Registro guardado correctamente en la colección \"Registros\".",
  "data": {
    "id": "aB3k9XzLmP",
    "altura": 75.5,
    "presion": 120.2,
    "caudal": 14.8,
    "temperatura": 22.4,
    "estadoExtractor": 1,
    "createdAt": "2026-09-17T00:24:00.000Z"
  }
}
```

---

### 📋 2. Obtener Lecturas Recientes

#### `GET /api/registros`
Obtiene los **10 registros más recientes** almacenados en Firestore, ordenados de forma descendente por fecha de creación (`createdAt desc`).

**Respuesta Exitosa `200 OK`:**
```json
{
  "ok": true,
  "total": 10,
  "data": [
    {
      "id": "aB3k9XzLmP",
      "altura": 75.5,
      "presion": 120.2,
      "caudal": 14.8,
      "temperatura": 22.4,
      "estadoExtractor": 1,
      "createdAt": "2026-09-17T00:24:00.000Z",
      "fechaHora": "17/09/2026, 00:24:00"
    }
  ]
}
```

---

### 📊 3. Registrar Nivel de Forma Individual

#### `POST /api/nivel`
Registra un dato aislado de nivel en la colección `Nivel`.

**Body (JSON):**
```json
{
  "nivel": 85.0
}
```

**Respuesta Exitosa `200 OK`:**
```json
{
  "ok": true,
  "message": "Registro guardado correctamente en la colección \"Nivel\".",
  "data": {
    "id": "xY123Z",
    "nivel": 85.0,
    "createdAt": "2026-09-17T00:24:00.000Z"
  }
}
```

---

### 🔴 4. Registrar Presión de Forma Individual

#### `POST /api/presion`
Registra un dato aislado de presión en la colección `Presion`.

**Body (JSON):**
```json
{
  "presion": 130.0
}
```

**Respuesta Exitosa `200 OK`:**
```json
{
  "ok": true,
  "message": "Registro guardado correctamente en la colección \"Presion\".",
  "data": {
    "id": "pK987Q",
    "presion": 130.0,
    "createdAt": "2026-09-17T00:24:00.000Z"
  }
}
```

---

## ❌ Respuestas de Error Estándar

| Código HTTP | Causa Principal | Ejemplo de Mensaje |
|---|---|---|
| **`400 Bad Request`** | Campo requerido faltante o tipo de dato no numérico | `{"ok": false, "message": "Los campos \"altura\", \"presion\"... son requeridos."}` |
| **`500 Internal Server Error`** | Fallo en conexión con Firestore o error no controlado | `{"ok": false, "message": "Error al intentar guardar el registro.", "error": "..."}` |

---

## 🗄️ Estructura de Firestore

Base de datos NoSQL organizada en 3 colecciones:

| Colección | Campos Guardados | Descripción |
|---|---|---|
| `Registros` | `altura`, `presion`, `caudal`, `temperatura`, `estadoExtractor`, `createdAt` | Lecturas completas integradas de la estación telemétrica |
| `Nivel` | `nivel`, `createdAt` | Registros históricos individuales del sensor de nivel |
| `Presion` | `presion`, `createdAt` | Registros históricos individuales del sensor de presión |

---

## 📐 Decisiones de Arquitectura y Diseño

Para conocer el detalle exhaustivo del proceso de toma de decisiones técnicas, diseño del frontend, evolución del modelo telemétrico y optimizaciones de rendimiento, consulta el archivo:

👉 **[DECISIONES_ARQUITECTURA.md](file:///c:/Users/Ismael/Documents/github/Proyecto_Comunitarias/DECISIONES_ARQUITECTURA.md)**

---

## 👤 Autor

**Ismael** — *Proyecto Comunitarias*
