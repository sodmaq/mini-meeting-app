import express from 'express';
import cors from 'cors';
import { createRoomController } from './controllers/roomController.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

export function createApp({ roomService, clientOrigins }) {
  const app = express();
  const controller = createRoomController(roomService);

  app.disable('x-powered-by');
  app.use(cors({ origin: clientOrigins, methods: ['GET', 'POST'] }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', controller.health);
  app.get('/api/ice-servers', controller.iceServers);
  app.post('/api/rooms', controller.create);
  app.get('/api/rooms/:roomId', controller.info);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
