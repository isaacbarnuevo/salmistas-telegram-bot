# Salmistas Telegram Bot

Bot de Telegram para enviar notificaciones automáticas a los salmistas.

## Configuración

1. Crea un bot en Telegram con @BotFather
2. Copia el archivo `.env.example` a `.env`
3. Añade tu token del bot en `.env`

## Instalación

```bash
npm install
```

## Ejecución

```bash
npm start
```

## Despliegue en Railway

1. Conecta tu repositorio de GitHub
2. Añade las variables de entorno en Railway
3. Railway desplegará automáticamente

## Comandos del Bot

- `/start` - Inicia el bot
- `/registrar <NombreSalmista>` - Vincula tu Telegram con tu nombre de salmista
- `/estado` - Ver tu estado de registro
- `/ayuda` - Ver comandos disponibles

## API Endpoints

- `POST /api/sync` - Sincronizar asignaciones desde la app
- `GET /api/health` - Health check
