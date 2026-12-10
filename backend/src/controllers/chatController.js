import Chat from '../models/Chat.js';
import { notifyNewChat } from '../utils/notify.js';

export const createChat = async (req, res) => {
  try {
    const { subject, message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ message: 'Message is required' });
    }

    let chat = await Chat.findOne({
      user: req.user._id,
      $or: [{ status: 'open' }, { status: { $exists: false } }],
    });

    if (!chat) {
      chat = await Chat.create({
        user: req.user._id,
        userName: req.user.name,
        userEmail: req.user.email,
        subject: subject || 'General Inquiry',
        status: 'open',
        messages: [{
          sender: 'customer',
          text: message.trim(),
        }],
      });
    } else {
      chat.messages.push({
        sender: 'customer',
        text: message.trim(),
      });
      chat.lastMessageAt = new Date();
      await chat.save();
    }

    notifyNewChat(chat);
    res.status(201).json(chat);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyChat = async (req, res) => {
  try {
    const chat = await Chat.findOne({
      user: req.user._id,
      $or: [{ status: 'open' }, { status: { $exists: false } }],
    });

    if (!chat) {
      return res.json(null);
    }

    chat.messages.forEach((msg) => {
      if (msg.sender === 'admin' && !msg.read) {
        msg.read = true;
      }
    });
    await chat.save();

    res.json(chat);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getAllChats = async (req, res) => {
  try {
    const { status, page = 1, limit = 20, search } = req.query;

    const filter = {};
    const clauses = [];
    // Legacy chats may have no status field — treat them as open.
    if (status === 'open') clauses.push({ $or: [{ status: 'open' }, { status: { $exists: false } }] });
    else if (status) clauses.push({ status });
    if (search) {
      clauses.push({
        $or: [
          { userName: { $regex: search, $options: 'i' } },
          { userEmail: { $regex: search, $options: 'i' } },
          { subject: { $regex: search, $options: 'i' } },
          { 'messages.text': { $regex: search, $options: 'i' } },
        ],
      });
    }
    if (clauses.length === 1) Object.assign(filter, clauses[0]);
    else if (clauses.length > 1) filter.$and = clauses;

    const chats = await Chat.find(filter)
      .sort({ lastMessageAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .select('user userName userEmail subject status lastMessageAt messages');

    const total = await Chat.countDocuments(filter);

    const chatsWithUnread = chats.map((chat) => {
      const unreadCount = chat.messages.filter(
        (msg) => msg.sender === 'customer' && !msg.read
      ).length;
      const lastMessage = chat.messages[chat.messages.length - 1]?.text || '';
      return {
        _id: chat._id,
        user: chat.user,
        userName: chat.userName,
        userEmail: chat.userEmail,
        subject: chat.subject,
        status: chat.status,
        lastMessageAt: chat.lastMessageAt,
        unreadCount,
        lastMessage,
      };
    });

    res.json({ chats: chatsWithUnread, total, page: parseInt(page), pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getChatById = async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.id).populate('user', 'name email phone');

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    chat.messages.forEach((msg) => {
      if (msg.sender === 'customer' && !msg.read) {
        msg.read = true;
      }
    });
    await chat.save();

    res.json(chat);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const adminReply = async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ message: 'Message is required' });
    }

    const chat = await Chat.findById(req.params.id);

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    chat.messages.push({
      sender: 'admin',
      text: message.trim(),
    });
    chat.lastMessageAt = new Date();
    await chat.save();

    res.json(chat);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const reopenChat = async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.id);

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    chat.status = 'open';
    chat.lastMessageAt = new Date();
    await chat.save();

    res.json(chat);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const closeChat = async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.id);

    if (!chat) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    chat.status = 'closed';
    await chat.save();

    res.json(chat);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
