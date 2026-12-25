# EJS Email Template Viewer

A modern web application for creating, previewing, and testing EJS email templates with a live Express.js backend for sending test emails.

## Features

- **Live preview** at desktop and mobile width, in light and dark mode
- **Code editor** with highlighting, search, formatting (`Shift+Alt+F`), and completion of your variables and partials
- **Clear errors** with the file and line, and one click to add a missing variable
- **Partials**: header, footer and any others you add, using regular EJS includes
- **Several templates**, saved automatically in the browser, with starters for common emails
- **Data sets** to switch a template between cases, such as paid and unpaid
- **Import, export and share links**
- **Email checks** for Gmail's size limit, missing alt text, relative URLs and more, plus CSS inlining
- **Test emails** over SMTP with a custom subject

## Tech Stack

### Frontend
- React 18 with TypeScript
- Vite for build tooling
- Tailwind CSS for styling
- EJS for template rendering, in an isolated sandbox
- CodeMirror for editing
- React Hot Toast for notifications

### Backend
- Express.js with TypeScript
- Nodemailer for email sending
- Mailtrap for SMTP testing
- Swagger for API documentation

## Prerequisites

- Node.js 18+ and npm/yarn
- Mailtrap account for email testing

## Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/wt-sailor/ejs-viewer.git
   cd ejs-viewer
   ```

2. **Install frontend dependencies**
   ```bash
   yarn install
   ```

3. **Install backend dependencies**
   ```bash
   cd server
   yarn install
   cd ..
   ```

4. **Configure environment variables**

   **Frontend (.env)**
   ```env
   VITE_API_URL=http://localhost:3001
   ```

   **Backend (server/.env)**

   ```bash
   cp server/.env.example server/.env
   ```

   Then fill in your SMTP details. This file holds secrets, so it is not tracked by git.

   The example file also lists the test email limits. If the server runs behind a
   reverse proxy such as nginx, set `TRUST_PROXY` to the number of proxies.
   Otherwise all visitors share one limit.

## Development

1. **Start the backend server**
   ```bash
   cd server
   yarn dev
   ```
   The server will start on http://localhost:3001 with hot reloading.

2. **Start the frontend development server**
   ```bash
   yarn dev
   ```
   The app will be available at http://localhost:5173 (or next available port).

## Production Build

1. **Build the frontend**
   ```bash
   yarn build
   ```

2. **Build the backend**
   ```bash
   cd server
   yarn build
   ```

3. **Start the production server**
   ```bash
   cd server
   yarn start
   ```

## Usage

1. **Pick a template** from the menu at the top, or start from a file
2. **Edit** the subject, body and partials, and set the variables under Data
3. **Check** the preview, the HTML and the Checks tab
4. **Send** a test email, download the HTML, or share a link

Share links hold the template and the selected data set in the part of the URL
after `#`, which is not sent to the server.

## API Documentation

When the server is running, visit http://localhost:3001/api/api-docs for Swagger API documentation.

### Send Email Endpoint

```bash
POST /api/send-email
Content-Type: application/json

{
  "html": "<h1>Test Email</h1>",
  "subject": "Hello",
  "recipientEmail": "test@example.com"
}
```

## Project Structure

```
ejs-viewer/
├── public/                  # Icons, manifest, robots.txt
├── server/
│   ├── src/
│   │   ├── emailService.ts  # Email sending service
│   │   └── index.ts         # Express server
│   ├── package.json
│   └── tsconfig.json
├── src/
│   ├── components/          # React components
│   ├── context/             # Theme and dialogs
│   ├── hooks/               # Workspace storage and rendering
│   ├── lib/                 # Sandbox, sharing, checks and other logic
│   ├── starters/            # Starter templates
│   └── App.tsx              # Main app component
├── .env                     # Frontend environment variables
├── package.json
├── vite.config.ts
└── README.md
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

MIT License - see LICENSE file for details
