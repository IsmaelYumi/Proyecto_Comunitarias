import * as admin from 'firebase-admin';

const serviceAccount: admin.ServiceAccount = {
  projectId: process.env.FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: process.env.FIREBASE_PRIVATE_KEY ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') : undefined,
};

if (!admin.apps.length) {
  try {
    if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      console.log('Conexión exitosa a Firebase');
    } else {
      // Inicialización con projectId para desarrollo local y pruebas (Semana 2)
      admin.initializeApp({
        projectId: process.env.FIREBASE_PROJECT_ID || 'aquamonitor-dev-local'
      });
      console.log('ℹ️ Firebase inicializado en modo local de desarrollo');
    }
  } catch (error) {
    console.error('Error al inicializar Firebase:', error);
  }
}
// Exportamos las herramientas comunes de Firebase
export const db = admin.firestore();
export default admin;
