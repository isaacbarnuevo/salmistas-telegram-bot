require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const TelegramBot = require('node-telegram-bot-api');
const Database = require('better-sqlite3');

// ============================================
// CONFIGURACIÓN
// ============================================

const app = express();
const PORT = process.env.PORT || 3000;

// Inicializar base de datos SQLite
const db = new Database('salmistas.db');

// Crear tablas si no existen
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_id TEXT UNIQUE NOT NULL,
    telegram_username TEXT,
    salmista_name TEXT NOT NULL,
    registered_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date_key TEXT UNIQUE NOT NULL,
    type TEXT NOT NULL,
    value TEXT NOT NULL,
    group_members TEXT
  );

  CREATE TABLE IF NOT EXISTS confirmations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date_key TEXT NOT NULL,
    telegram_id TEXT NOT NULL,
    status TEXT NOT NULL,
    confirmed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(date_key, telegram_id)
  );
`);

// Inicializar bot de Telegram
const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: true });

app.use(cors());
app.use(express.json());

// ============================================
// COMANDOS DEL BOT DE TELEGRAM
// ============================================

// /start - Mensaje de bienvenida
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(chatId, 
    `🎵 *¡Bienvenido al Bot de Salmistas!*\n\n` +
    `Este bot te avisará el mismo día por la mañana cuando te toque servir.\n\n` +
    `*Para registrarte:*\n` +
    `Escribe: \`/registrar TuNombre\`\n\n` +
    `Por ejemplo: \`/registrar Sara\` o \`/registrar Isaac B.\`\n\n` +
    `_Usa el mismo nombre que aparece en la app de salmistas._`,
    { parse_mode: 'Markdown' }
  );
});

// /registrar <nombre> - Vincular Telegram con nombre de salmista
bot.onText(/\/registrar (.+)/, (msg, match) => {
  const chatId = msg.chat.id;
  const telegramId = msg.from.id.toString();
  const telegramUsername = msg.from.username || null;
  const salmistaName = match[1].trim();

  try {
    // Verificar si ya está registrado
    const existing = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId);
    
    if (existing) {
      // Actualizar nombre
      db.prepare('UPDATE users SET salmista_name = ?, telegram_username = ? WHERE telegram_id = ?')
        .run(salmistaName, telegramUsername, telegramId);
      
      bot.sendMessage(chatId, 
        `✅ *¡Actualizado!*\n\nAhora estás registrado como: *${salmistaName}*\n\n` +
        `Recibirás un aviso a las 8:00 AM cuando te toque servir.`,
        { parse_mode: 'Markdown' }
      );
    } else {
      // Nuevo registro
      db.prepare('INSERT INTO users (telegram_id, telegram_username, salmista_name) VALUES (?, ?, ?)')
        .run(telegramId, telegramUsername, salmistaName);
      
      bot.sendMessage(chatId, 
        `🎉 *¡Registro exitoso!*\n\nBienvenido/a, *${salmistaName}*\n\n` +
        `Recibirás un aviso a las 8:00 AM cuando te toque servir.`,
        { parse_mode: 'Markdown' }
      );
    }
  } catch (error) {
    console.error('Error registrando usuario:', error);
    bot.sendMessage(chatId, '❌ Error al registrar. Inténtalo de nuevo.');
  }
});

// /estado - Ver estado de registro
bot.onText(/\/estado/, (msg) => {
  const chatId = msg.chat.id;
  const telegramId = msg.from.id.toString();

  const user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId);

  if (user) {
    bot.sendMessage(chatId, 
      `📋 *Tu estado:*\n\n` +
      `Nombre: *${user.salmista_name}*\n` +
      `Registrado desde: ${new Date(user.registered_at).toLocaleDateString('es-ES')}\n\n` +
      `✅ Recibirás notificaciones cuando te toque.`,
      { parse_mode: 'Markdown' }
    );
  } else {
    bot.sendMessage(chatId, 
      `❌ No estás registrado.\n\nUsa \`/registrar TuNombre\` para registrarte.`,
      { parse_mode: 'Markdown' }
    );
  }
});

// /ayuda - Comandos disponibles
bot.onText(/\/ayuda/, (msg) => {
  bot.sendMessage(msg.chat.id, 
    `📖 *Comandos disponibles:*\n\n` +
    `/start - Mensaje de bienvenida\n` +
    `/registrar <nombre> - Vincular tu Telegram\n` +
    `/estado - Ver tu estado de registro\n` +
    `/ayuda - Ver esta ayuda`,
    { parse_mode: 'Markdown' }
  );
});

// ============================================
// BOTONES DE CONFIRMACIÓN
// ============================================

bot.on('callback_query', async (callbackQuery) => {
  const chatId = callbackQuery.message.chat.id;
  const telegramId = callbackQuery.from.id.toString();
  const data = callbackQuery.data;

  // Formato: confirm_DATEKEY o cannot_DATEKEY
  const [action, dateKey] = data.split('_', 2);
  const fullDateKey = data.substring(action.length + 1); // Por si dateKey tiene guiones

  try {
    if (action === 'confirm') {
      db.prepare('INSERT OR REPLACE INTO confirmations (date_key, telegram_id, status) VALUES (?, ?, ?)')
        .run(fullDateKey, telegramId, 'confirmed');
      
      await bot.answerCallbackQuery(callbackQuery.id, { text: '✅ ¡Confirmado!' });
      await bot.editMessageReplyMarkup(
        { inline_keyboard: [[{ text: '✅ Confirmado', callback_data: 'done' }]] },
        { chat_id: chatId, message_id: callbackQuery.message.message_id }
      );
    } else if (action === 'cannot') {
      db.prepare('INSERT OR REPLACE INTO confirmations (date_key, telegram_id, status) VALUES (?, ?, ?)')
        .run(fullDateKey, telegramId, 'cannot');
      
      await bot.answerCallbackQuery(callbackQuery.id, { text: '📝 Notificado. Avisa al coordinador.' });
      await bot.editMessageReplyMarkup(
        { inline_keyboard: [[{ text: '❌ No puedo (notificado)', callback_data: 'done' }]] },
        { chat_id: chatId, message_id: callbackQuery.message.message_id }
      );

      // Notificar al admin (buscar a "Isaac B." o el primer registrado)
      const admin = db.prepare("SELECT * FROM users WHERE salmista_name LIKE '%Isaac%' OR id = 1").get();
      if (admin && admin.telegram_id !== telegramId) {
        const user = db.prepare('SELECT salmista_name FROM users WHERE telegram_id = ?').get(telegramId);
        const [year, month, day] = fullDateKey.split('-').map(Number);
        const dateStr = new Date(year, month, day).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
        
        bot.sendMessage(admin.telegram_id,
          `⚠️ *Aviso de ausencia*\n\n` +
          `*${user?.salmista_name || 'Un salmista'}* no puede asistir el *${dateStr}*.\n\n` +
          `Puede que necesites buscar un sustituto.`,
          { parse_mode: 'Markdown' }
        );
      }
    }
  } catch (error) {
    console.error('Error en callback:', error);
    await bot.answerCallbackQuery(callbackQuery.id, { text: 'Error. Inténtalo de nuevo.' });
  }
});

// ============================================
// CRON JOB - NOTIFICACIONES DIARIAS 8:00 AM
// ============================================

// Ejecutar cada día a las 8:00 AM (hora de Madrid)
cron.schedule('0 8 * * *', () => {
  console.log('⏰ Ejecutando notificaciones diarias...');
  sendDailyNotifications();
}, {
  timezone: 'Europe/Madrid'
});

async function sendDailyNotifications() {
  const today = new Date();
  const dateKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
  
  console.log(`Buscando asignación para: ${dateKey}`);

  // Buscar si hay asignación para hoy
  const assignment = db.prepare('SELECT * FROM assignments WHERE date_key = ?').get(dateKey);

  if (!assignment) {
    console.log('No hay asignación para hoy.');
    return;
  }

  const dateStr = today.toLocaleDateString('es-ES', { 
    weekday: 'long', 
    day: 'numeric', 
    month: 'long' 
  });

  if (assignment.type === 'group') {
    // Obtener miembros del grupo
    const members = assignment.group_members ? JSON.parse(assignment.group_members) : [];
    const memberNames = members.map(m => m.name).join(', ');

    // Buscar usuarios registrados que estén en este grupo
    for (const member of members) {
      // Buscar por nombre exacto o similar
      const user = db.prepare(
        "SELECT * FROM users WHERE salmista_name = ? OR salmista_name LIKE ?"
      ).get(member.name, `%${member.name}%`);

      if (user) {
        const message = 
          `🎵 *¡Buenos días ${member.name}!*\n\n` +
          `Hoy es tu turno de salmista.\n\n` +
          `📅 *${dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}*\n` +
          `👥 *Grupo ${assignment.value}:* ${memberNames}\n\n` +
          `¡Que Dios te bendiga! 🙏`;

        const keyboard = {
          inline_keyboard: [
            [
              { text: '✅ Confirmo asistencia', callback_data: `confirm_${dateKey}` },
              { text: '❌ No puedo', callback_data: `cannot_${dateKey}` }
            ]
          ]
        };

        try {
          await bot.sendMessage(user.telegram_id, message, { 
            parse_mode: 'Markdown',
            reply_markup: keyboard
          });
          console.log(`✅ Notificación enviada a ${member.name}`);
        } catch (error) {
          console.error(`❌ Error enviando a ${member.name}:`, error.message);
        }
      } else {
        console.log(`⚠️ Usuario ${member.name} no registrado en Telegram`);
      }
    }
  } else if (assignment.type === 'special') {
    // Evento especial - notificar a todos los usuarios registrados
    const users = db.prepare('SELECT * FROM users').all();
    
    for (const user of users) {
      const message = 
        `🌟 *¡Buenos días ${user.salmista_name}!*\n\n` +
        `Hoy hay un *evento especial*:\n\n` +
        `📅 *${dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}*\n` +
        `✨ *${assignment.value}*\n\n` +
        `¡Que Dios te bendiga! 🙏`;

      try {
        await bot.sendMessage(user.telegram_id, message, { parse_mode: 'Markdown' });
      } catch (error) {
        console.error(`Error enviando a ${user.salmista_name}:`, error.message);
      }
    }
  }
}

// ============================================
// API REST
// ============================================

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Sincronizar asignaciones desde la app React
app.post('/api/sync', (req, res) => {
  try {
    const { assignments, groups } = req.body;

    if (!assignments || !groups) {
      return res.status(400).json({ error: 'Se requieren assignments y groups' });
    }

    // Limpiar asignaciones antiguas
    db.prepare('DELETE FROM assignments').run();

    // Insertar nuevas asignaciones
    const insert = db.prepare(
      'INSERT INTO assignments (date_key, type, value, group_members) VALUES (?, ?, ?, ?)'
    );

    for (const [dateKey, assignment] of Object.entries(assignments)) {
      const groupMembers = assignment.type === 'group' 
        ? JSON.stringify(groups[assignment.value] || [])
        : null;
      
      insert.run(dateKey, assignment.type, assignment.value, groupMembers);
    }

    console.log(`✅ Sincronizadas ${Object.keys(assignments).length} asignaciones`);
    res.json({ 
      success: true, 
      count: Object.keys(assignments).length,
      message: 'Asignaciones sincronizadas correctamente'
    });
  } catch (error) {
    console.error('Error sincronizando:', error);
    res.status(500).json({ error: 'Error al sincronizar' });
  }
});

// Ver usuarios registrados (para debug)
app.get('/api/users', (req, res) => {
  const users = db.prepare('SELECT id, salmista_name, telegram_username, registered_at FROM users').all();
  res.json(users);
});

// Ver asignaciones (para debug)
app.get('/api/assignments', (req, res) => {
  const assignments = db.prepare('SELECT * FROM assignments ORDER BY date_key').all();
  res.json(assignments);
});

// Enviar notificaciones manualmente (para testing)
app.post('/api/test-notify', async (req, res) => {
  try {
    await sendDailyNotifications();
    res.json({ success: true, message: 'Notificaciones enviadas' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// INICIAR SERVIDOR
// ============================================

app.listen(PORT, () => {
  console.log(`
🚀 Servidor iniciado en puerto ${PORT}
📱 Bot de Telegram activo
⏰ Notificaciones programadas para las 8:00 AM (Madrid)

Endpoints:
  GET  /api/health      - Estado del servidor
  POST /api/sync        - Sincronizar asignaciones
  GET  /api/users       - Ver usuarios registrados
  GET  /api/assignments - Ver asignaciones
  POST /api/test-notify - Probar notificaciones
  `);
});
