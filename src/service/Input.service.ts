import { db } from '../config/firebasebase.config';
import { getMockRegistros, addMockRegistro } from '../mock/telemetry.mock';

export interface RegistroInput {
  altura: number;
  presion: number;
  caudal: number;
  temperatura: number;
  estadoExtractor: number;
}

export class InputService {

  async guardarRegistro(data: RegistroInput) {
    try {
      if (!db) {
        return addMockRegistro(data);
      }

      const nuevoRegistro = {
        altura: data.altura,
        presion: data.presion,
        caudal: data.caudal,
        temperatura: data.temperatura,
        estadoExtractor: data.estadoExtractor,
        createdAt: new Date()
      };

      const docRef = await db.collection('Registros').add(nuevoRegistro);

      return {
        id: docRef.id,
        ...nuevoRegistro
      };
    } catch (error: any) {
      // Fallback a memoria si Firestore no está disponible
      return addMockRegistro(data);
    }
  }

  async guardarNivel(nivel: number) {
    try {
      if (!db) {
        return { id: `mock-${Date.now()}`, nivel, createdAt: new Date() };
      }

      const docRef = await db.collection('Nivel').add({
        nivel,
        createdAt: new Date()
      });
      return {
        id: docRef.id,
        nivel,
        createdAt: new Date()
      };
    } catch (error: any) {
      throw new Error('Error al guardar el nivel: ' + error.message);
    }
  }

  async guardarPresion(presion: number) {
    try {
      if (!db) {
        return { id: `mock-${Date.now()}`, presion, createdAt: new Date() };
      }

      const docRef = await db.collection('Presion').add({
        presion,
        createdAt: new Date()
      });
      return {
        id: docRef.id,
        presion,
        createdAt: new Date()
      };
    } catch (error: any) {
      throw new Error('Error al guardar la presion: ' + error.message);
    }
  }

  async getRegistros() {
    try {
      if (!db) {
        return getMockRegistros();
      }

      const snapshot = await db.collection('Registros').orderBy('createdAt', 'desc').limit(10).get();
      if (snapshot.empty) {
        return [];
      }

      return snapshot.docs.map(doc => {
        const data = doc.data();
        const timestamp = data.createdAt;

        // Convierte el Timestamp de Firestore a un string legible
        const fechaHora = timestamp?.toDate
          ? timestamp.toDate().toLocaleString('es-MX', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
          })
          : String(timestamp);

        return {
          id: doc.id,
          altura: data.altura ?? data.nivel,
          presion: data.presion,
          caudal: data.caudal,
          temperatura: data.temperatura,
          estadoExtractor: data.estadoExtractor,
          createdAt: timestamp?.toDate ? timestamp.toDate().toISOString() : String(timestamp),
          fechaHora
        };
      });
    } catch (error: any) {
      // Fallback transparente a datos mock cuando no hay conexión a Firestore
      return getMockRegistros();
    }
  }
}
