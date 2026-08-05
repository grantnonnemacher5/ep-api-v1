const { Text } = require("../../api/client")
const {buildFrame, createHeaderWithText, applyLogo} = require("../../miro-helpers")
module.exports = async (params) => {
  const {board, project, property, brandColor, avoidance_reports, frames, logoUrl} = params;
  const titleText = "Weather Normalized Data"
  const frame = await buildFrame({ board, frames, titleText})

  frames.push(frame)

  const titleRectangle = await createHeaderWithText({board, frame, brandColor, titleText})

  const alphaId = property.weather_station.alpha_id

  const texts = [
    `<b>Weather Normalized Data</b> uses a linear regression model built from baseline usage and weather (Degree Day) data, and adjusts baseline usage of subsequent months according to their measured degree day data.`,
    `This degree day data is retrieved from weather station <b>${alphaId}</b>.`,
  ];

  texts.forEach(async (line, index) => {
    await Text.create(board.id, {
      data: {content: line},
      position: {
        x: frame.position.x,
        y: titleRectangle.position.y + 220 + (index * 240),
      },
      geometry: {
        width: frame.geometry.width - 96,
      },
      style: {
        fontSize: 48,
        textAlign: 'center',
        color: '#000000',
      },
    });
  });

  await applyLogo({board, frame, logoUrl})
}