const multer = require("multer");
const storage = multer.memoryStorage(); // Stick with this for now, but watch RAM usage!

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    // Images
    'image/jpeg', 'image/png', 'image/tiff', 'image/gif',
    'image/bmp', 'image/webp', 'image/heic', // Added for broader scan/photo support

    // Documents
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // DOCX
    'application/msword', // DOC (older Word)
    'application/rtf', // RTF
    'application/vnd.oasis.opendocument.text', // ODT (OpenDocument)

    // Spreadsheets/Data
    'text/csv', 'application/csv', // CSV variations
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // XLSX
    'application/vnd.ms-excel', // XLS (older Excel)
    'application/vnd.oasis.opendocument.spreadsheet', // ODS (OpenDocument)

    // Archives
    'application/zip', 'application/x-zip-compressed', 'multipart/x-zip', 'application/x-compressed', // ZIP variations
    'application/x-7z-compressed', // 7Z
    'application/x-rar-compressed', 'application/vnd.rar', 'application/rar', // RAR variations

    // Other text/data
    'text/plain',
    'application/xml', 'text/xml', // XML for structured data
    'application/json' // JSON for exports
  ];

  if (allowedTypes.includes(file.mimetype)) {
    console.log("Allowing file upload of type ", file.mimetype)
    cb(null, true);
  } else {
    console.log("Disallowing file upload of type ", file.mimetype)
    cb(null, false); // Or cb(new Error('Invalid file type'), false) if you wanna error out
  }
};

const upload = multer({
  storage,
  limits: {
    fileSize: 1024 * 1024 * 50, // 50MB per file - reasonable for bills/archives
    files: 100 // Cap at 100 files per upload to avoid overload
  },
  fileFilter
});

module.exports = upload;