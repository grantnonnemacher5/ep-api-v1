const { Text } = require("../../api/client")
const {buildFrame, createHeaderWithText, applyLogo} = require("../../miro-helpers")
module.exports = async (params) => {
  const {board, project, property, brandColor, avoidance_reports, frames, logoUrl} = params;
  const titleText = "Methodology"
  const frame = await buildFrame({ board, frames, titleText})

  params.frames.push(frame)

  const titleRectangle = await createHeaderWithText({board, frame, brandColor, titleText})

  // Step 4: Add three lines of text underneath the rectangle
  const firstMonth = new Date(project.baseline_start_month);
  const lastMonth = new Date(project.baseline_end_month);
  const formattedFirstMonth = firstMonth.toLocaleString('default', { month: 'long', year: 'numeric' });
  const formattedLastMonth = lastMonth.toLocaleString('default', { month: 'long', year: 'numeric' });
  const baselinePeriodText = `This report uses a 12-month baseline period of<br><b>${formattedFirstMonth} - ${formattedLastMonth}</b>`;

  const texts = [
    `These cost avoidance calculations adhere to the ASHRAE standard. This involves comparing a 12-month historical baseline of utility usage with subsequent billing data to identify and quantify cost savings.<br><br>Data is reported as billed, sourced directly from utility invoices collected and validated by EnergyPrint.`,
    baselinePeriodText,
  ];

  texts.forEach(async (line, index) => {
    await Text.create(board.id, {
      data: {content: line},
      position: {
        x: frame.position.x,
        y: titleRectangle.position.y + 320 + (index * 340),
      },
      geometry: {
        width: frame.geometry.width - 96,
      },
      style: {
        fontSize: 48,
        textAlign: index == 0 ? 'left' : 'center',
        color: '#000000',
      },
    });
  });

  await applyLogo({board, frame, logoUrl})
}