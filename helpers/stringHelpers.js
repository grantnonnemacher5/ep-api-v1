function titleizeSnakeCase(str) {
  return str
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function cleanNumber(inputString) {
  const cleanNumberString = `${inputString}`.replace(/[^\d.]/ig, "");
  return cleanNumberString ? cleanNumberString : null;
}

module.exports = {
  titleizeSnakeCase,
  cleanNumber
}