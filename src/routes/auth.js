import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
const router = Router();
function tokenFor(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}
function safeUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role };
}
router.post("/signup", async (req, res, next) => {
  try {
    const { email, password, name } = req.body;
    if (!email || !password || !name)
      return res
        .status(400)
        .json({ message: "name, email and password are required" });
    if (password.length < 8)
      return res
        .status(400)
        .json({ message: "Password must be at least 8 characters" });
    const normalized = email.toLowerCase().trim();
    if (await User.exists({ email: normalized }))
      return res.status(409).json({ message: "Email already registered" });
    const role =
      normalized === (process.env.ADMIN_EMAIL || "").toLowerCase()
        ? "admin"
        : "fan";
    const user = await User.create({
      name,
      email: normalized,
      password: await bcrypt.hash(password, 12),
      role,
    });
    res.status(201).json({ token: tokenFor(user), user: safeUser(user) });
  } catch (e) {
    next(e);
  }
});
router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({
      email: String(email || "")
        .toLowerCase()
        .trim(),
    }).select("+password");
    if (!user || !(await bcrypt.compare(password || "", user.password)))
      return res.status(401).json({ message: "Invalid email or password" });
    res.json({ token: tokenFor(user), user: safeUser(user) });
  } catch (e) {
    next(e);
  }
});
export default router;
