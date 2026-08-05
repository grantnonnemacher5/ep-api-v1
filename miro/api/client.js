require("dotenv").config()

const Auth = require("./auth")
const Board = require("./boards")
const Frame = require("./Frame")
const Image = require("./Image")
const Shape = require("./Shape")
const Text = require("./Text")

module.exports = {
  Auth,
  Board,
  Frame,
  Image,
  Shape,
  Text
}