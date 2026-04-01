var express = require("express");
var router = express.Router();
let mongoose = require("mongoose");
let messageModel = require("../schemas/messages");
let userModel = require("../schemas/users");
let { CheckLogin } = require("../utils/authHandler");

router.get("/", CheckLogin, async function (req, res, next) {
  try {
    let currentUserId = req.user._id.toString();
    let messages = await messageModel
      .find({
        $or: [{ from: currentUserId }, { to: currentUserId }]
      })
      .sort({ createdAt: -1 })
      .populate("from", "username email fullName avatarUrl")
      .populate("to", "username email fullName avatarUrl");

    let latestMessages = [];
    let conversationUsers = new Set();

    for (let message of messages) {
      let partnerId =
        message.from._id.toString() === currentUserId
          ? message.to._id.toString()
          : message.from._id.toString();

      if (!conversationUsers.has(partnerId)) {
        conversationUsers.add(partnerId);
        latestMessages.push(message);
      }
    }

    res.send(latestMessages);
  } catch (error) {
    res.status(400).send({ message: error.message });
  }
});

router.get("/:userId", CheckLogin, async function (req, res, next) {
  try {
    let currentUserId = req.user._id.toString();
    let targetUserId = req.params.userId;

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).send({ message: "user id is invalid" });
    }

    let targetUser = await userModel.findById(targetUserId);
    if (!targetUser || targetUser.isDeleted) {
      return res.status(404).send({ message: "user not found" });
    }

    let messages = await messageModel
      .find({
        $or: [
          { from: currentUserId, to: targetUserId },
          { from: targetUserId, to: currentUserId }
        ]
      })
      .sort({ createdAt: 1 })
      .populate("from", "username email fullName avatarUrl")
      .populate("to", "username email fullName avatarUrl");

    res.send(messages);
  } catch (error) {
    res.status(400).send({ message: error.message });
  }
});

router.post("/", CheckLogin, async function (req, res, next) {
  try {
    let from = req.user._id;
    let { to, messageContent } = req.body;

    if (!to || !mongoose.Types.ObjectId.isValid(to)) {
      return res.status(400).send({ message: "to is required and must be a valid user id" });
    }

    if (!messageContent || !messageContent.type || !messageContent.text) {
      return res.status(400).send({
        message: "messageContent.type and messageContent.text are required"
      });
    }

    if (!["file", "text"].includes(messageContent.type)) {
      return res.status(400).send({
        message: "messageContent.type must be file or text"
      });
    }

    let targetUser = await userModel.findById(to);
    if (!targetUser || targetUser.isDeleted) {
      return res.status(404).send({ message: "user not found" });
    }

    let newMessage = await messageModel.create({
      from,
      to,
      messageContent: {
        type: messageContent.type,
        text: messageContent.text
      }
    });

    let savedMessage = await messageModel
      .findById(newMessage._id)
      .populate("from", "username email fullName avatarUrl")
      .populate("to", "username email fullName avatarUrl");

    res.status(201).send(savedMessage);
  } catch (error) {
    res.status(400).send({ message: error.message });
  }
});

module.exports = router;
