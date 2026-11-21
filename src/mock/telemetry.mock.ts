import { RegistroInput } from '../service/Input.service';

interface MockRegistro extends RegistroInput {
  id: string;
  createdAt: Date;
  fechaHora: string;
}

const mockDatabase: MockRegistro[] = [
  {
    id: 'mock-rec-01',
    altura: 78.5,
    presion: 62.4,
    caudal: 14.2,
    temperatura: 21.8,
    estadoExtractor: 1,
    createdAt: new Date(Date.now() - 3600000 * 3),
    fechaHora: new Date(Date.now() - 3600000 * 3).toLocaleString('es-MX')
  },
  {
    id: 'mock-rec-02',
    altura: 76.0,
    presion: 64.0,
    caudal: 15.1,
    temperatura: 22.3,
    estadoExtractor: 1,
    createdAt: new Date(Date.now() - 3600000 * 2),
    fechaHora: new Date(Date.now() - 3600000 * 2).toLocaleString('es-MX')
  },
  {
    id: 'mock-rec-03',
    altura: 74.2,
    presion: 65.8,
    caudal: 16.0,
    temperatura: 23.0,
    estadoExtractor: 0,
    createdAt: new Date(Date.now() - 3600000),
    fechaHora: new Date(Date.now() - 3600000).toLocaleString('es-MX')
  },
  {
    id: 'mock-rec-04',
    altura: 72.8,
    presion: 68.2,
    caudal: 16.5,
    temperatura: 23.5,
    estadoExtractor: 1,
    createdAt: new Date(),
    fechaHora: new Date().toLocaleString('es-MX')
  }
];

export const getMockRegistros = (): MockRegistro[] => {
  return [...mockDatabase].reverse().slice(0, 10);
};

export const addMockRegistro = (data: RegistroInput): MockRegistro => {
  const now = new Date();
  const nuevo: MockRegistro = {
    id: `mock-${Date.now()}`,
    ...data,
    createdAt: now,
    fechaHora: now.toLocaleString('es-MX')
  };
  mockDatabase.push(nuevo);
  return nuevo;
};
