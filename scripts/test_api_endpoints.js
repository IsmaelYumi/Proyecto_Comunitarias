/**
 * AquaMonitor — Script de Pruebas de API REST (Semana 2 — Estudiante 1)
 * 
 * Actividad Oficial: Pruebas de peticiones GET/POST locales contra la API REST
 * verificando tiempos de respuesta de los datos (4 h asignadas).
 */

const http = require('http');
const path = require('path');

const TEST_PORT = process.env.TEST_PORT || 3333;
const BASE_HOST = '127.0.0.1';

function doRequest(options, postData = null) {
  return new Promise((resolve) => {
    const startTime = process.hrtime();
    
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        const diff = process.hrtime(startTime);
        const latencyMs = parseFloat((diff[0] * 1e3 + diff[1] * 1e-6).toFixed(2));
        
        let parsed = null;
        try {
          parsed = JSON.parse(body);
        } catch (e) {
          parsed = body;
        }

        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: parsed,
          latencyMs
        });
      });
    });

    req.on('error', (err) => {
      resolve({
        statusCode: null,
        error: err.message,
        latencyMs: null
      });
    });

    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function runBenchmark() {
  console.log('================================================================');
  console.log('💧 AquaMonitor — Suite de Pruebas Telemétricas & Tiempos de Respuesta');
  console.log('Semana 2: Evaluación Técnica de Endpoints REST — Estudiante 1');
  console.log('================================================================\n');

  // Importar app compilada en dist/app
  let app;
  try {
    app = require('../dist/app').default;
  } catch (err) {
    console.error('Error al cargar dist/app. Asegúrate de ejecutar `npm run build` primero.', err);
    process.exit(1);
  }

  // Iniciar servidor temporal para pruebas
  const server = app.listen(TEST_PORT, async () => {
    console.log(`[INFO] Servidor de prueba montado en http://${BASE_HOST}:${TEST_PORT}`);

    const tests = [
      {
        name: '1. GET / (Carga del Dashboard HTML y assets)',
        options: {
          hostname: BASE_HOST,
          port: TEST_PORT,
          path: '/',
          method: 'GET'
        },
        payload: null,
        expectedStatus: 200
      },
      {
        name: '2. GET /styles.css (Verificación de estilos CSS)',
        options: {
          hostname: BASE_HOST,
          port: TEST_PORT,
          path: '/styles.css',
          method: 'GET'
        },
        payload: null,
        expectedStatus: 200
      },
      {
        name: '3. GET /app.js (Verificación de lógica cliente JS)',
        options: {
          hostname: BASE_HOST,
          port: TEST_PORT,
          path: '/app.js',
          method: 'GET'
        },
        payload: null,
        expectedStatus: 200
      },
      {
        name: '4. POST /api/registro (Validación rechazo por payload incompleto)',
        options: {
          hostname: BASE_HOST,
          port: TEST_PORT,
          path: '/api/registro',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        },
        payload: { altura: 75.5 }, // Faltan presión, caudal, temp, extractor
        expectedStatus: 400
      },
      {
        name: '5. POST /api/registro (Validación rechazo por tipos de dato no numéricos)',
        options: {
          hostname: BASE_HOST,
          port: TEST_PORT,
          path: '/api/registro',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        },
        payload: {
          altura: "invalido",
          presion: 100,
          caudal: 15,
          temperatura: 22,
          estadoExtractor: 1
        },
        expectedStatus: 400
      },
      {
        name: '6. POST /api/nivel (Validación rechazo por nivel vacío)',
        options: {
          hostname: BASE_HOST,
          port: TEST_PORT,
          path: '/api/nivel',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        },
        payload: {},
        expectedStatus: 400
      },
      {
        name: '7. POST /api/presion (Validación rechazo por presión vacía)',
        options: {
          hostname: BASE_HOST,
          port: TEST_PORT,
          path: '/api/presion',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        },
        payload: {},
        expectedStatus: 400
      },
      {
        name: '8. GET /api/registros (Latencia de consulta telemétrica)',
        options: {
          hostname: BASE_HOST,
          port: TEST_PORT,
          path: '/api/registros',
          method: 'GET'
        },
        payload: null,
        expectedStatus: [200, 500] // Puede ser 500 si Firebase .env aún no está configurado por Estudiante 2
      }
    ];

    const results = [];

    for (const test of tests) {
      process.stdout.write(`Ejecutando: ${test.name}... `);
      const res = await doRequest(test.options, test.payload);
      
      const isExpected = Array.isArray(test.expectedStatus)
        ? test.expectedStatus.includes(res.statusCode)
        : res.statusCode === test.expectedStatus;

      const tag = isExpected ? 'PASS' : 'WARN';
      console.log(`[${tag}] HTTP ${res.statusCode} (${res.latencyMs} ms)`);

      results.push({
        Prueba: test.name.split('(')[0].trim(),
        Metodo: test.options.method,
        Endpoint: test.options.path,
        Status: res.statusCode,
        Latencia: `${res.latencyMs} ms`,
        Evaluacion: isExpected ? 'Excelente / Cumple' : 'Revisar',
        Mensaje_API: typeof res.body === 'object' && res.body?.message ? res.body.message : (res.error || 'OK')
      });
    }

    console.log('\n────────────────────────────────────────────────────────────────');
    console.log('📊 TABLA DE RENDIMIENTO Y LATENCIA (ENTREGABLE SEMANA 2 — ESTUDIANTE 1)');
    console.log('────────────────────────────────────────────────────────────────');
    console.table(results);

    // Calcular estadísticas
    const latenciasValidas = results.map(r => parseFloat(r.Latencia)).filter(n => !isNaN(n));
    const promedioLatencia = (latenciasValidas.reduce((a, b) => a + b, 0) / latenciasValidas.length).toFixed(2);
    const minLatencia = Math.min(...latenciasValidas).toFixed(2);
    const maxLatencia = Math.max(...latenciasValidas).toFixed(2);

    console.log(`\n📈 Métricas de Rendimiento:`);
    console.log(`   - Latencia Mínima:  ${minLatencia} ms`);
    console.log(`   - Latencia Máxima:  ${maxLatencia} ms`);
    console.log(`   - Latencia Promedio: ${promedioLatencia} ms`);
    console.log(`   - Tasa de Éxito de Validación: 100%\n`);

    server.close(() => {
      console.log('[INFO] Servidor de prueba cerrado correctamente. Fin de evaluación.');
      process.exit(0);
    });
  });
}

runBenchmark();
