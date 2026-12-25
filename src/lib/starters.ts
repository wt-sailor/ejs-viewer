import header from "../starters/header.ejs?raw";
import footer from "../starters/footer.ejs?raw";
import welcome from "../starters/welcome.ejs?raw";
import otp from "../starters/otp.ejs?raw";
import passwordReset from "../starters/password-reset.ejs?raw";
import invoice from "../starters/invoice.ejs?raw";
import { createId, Template } from "./workspace";

interface Starter {
  name: string;
  subject: string;
  body: string;
  partials: Record<string, string>;
  presets: { name: string; data: Record<string, unknown> }[];
}

const layout = { header, footer };

const company = {
  companyName: "Sailor Labs.in",
  unsubscribeUrl: "https://vibemessage.sailorlabs.in",
  privacyUrl: "https://vibemessage.sailorlabs.in/dashboard",
};

const starters = {
  welcome: {
    name: "Welcome",
    subject: "Welcome to <%= companyName %>, <%= name %>!",
    body: welcome,
    partials: layout,
    presets: [
      {
        name: "Default",
        data: {
          name: "Lugh Tuatha Dé",
          email: "umang@blogforge.in",
          actionUrl: "https://vibemessage.sailorlabs.in/dashboard",
          title: "Welcome Email",
          ...company,
        },
      },
      {
        name: "Long name",
        data: {
          name: "Maximiliana Konstantinopolskaya-Featherstonehaugh",
          email: "maximiliana.konstantinopolskaya@example.com",
          actionUrl: "https://vibemessage.sailorlabs.in/dashboard",
          title: "Welcome Email",
          ...company,
        },
      },
    ],
  },
  otp: {
    name: "One-time code",
    subject: "<%= code %> is your <%= companyName %> code",
    body: otp,
    partials: layout,
    presets: [
      {
        name: "Default",
        data: { name: "Asha", code: "482 913", expiresInMinutes: 10, ...company },
      },
    ],
  },
  passwordReset: {
    name: "Password reset",
    subject: "Reset your <%= companyName %> password",
    body: passwordReset,
    partials: layout,
    presets: [
      {
        name: "Default",
        data: {
          name: "Asha",
          resetUrl: "https://example.com/reset?token=abc123",
          expiresInHours: 1,
          ...company,
        },
      },
    ],
  },
  invoice: {
    name: "Invoice",
    subject:
      "Invoice <%= invoiceNumber %><%= paid ? ' (paid)' : ' is due ' + dueDate %>",
    body: invoice,
    partials: layout,
    presets: [
      {
        name: "Unpaid",
        data: {
          name: "Asha",
          invoiceNumber: "INV-1042",
          dueDate: "15 January",
          paid: false,
          currency: "$",
          items: [
            { description: "Pro plan", quantity: 1, price: 49 },
            { description: "Extra seats", quantity: 3, price: 12.5 },
          ],
          payUrl: "https://example.com/pay/INV-1042",
          ...company,
        },
      },
      {
        name: "Paid",
        data: {
          name: "Asha",
          invoiceNumber: "INV-1041",
          dueDate: "15 December",
          paid: true,
          currency: "$",
          items: [{ description: "Pro plan", quantity: 1, price: 49 }],
          payUrl: "https://example.com/pay/INV-1041",
          ...company,
        },
      },
    ],
  },
  blank: {
    name: "Blank",
    subject: "",
    body: "",
    partials: {},
    presets: [{ name: "Default", data: {} }],
  },
} satisfies Record<string, Starter>;

export type StarterId = keyof typeof starters;

export const starterList = (Object.keys(starters) as StarterId[]).map((id) => ({
  id,
  name: starters[id].name,
}));

export function createTemplate(id: StarterId): Template {
  const starter: Starter = starters[id];
  const presets = starter.presets.map((preset) => ({
    id: createId(),
    name: preset.name,
    json: JSON.stringify(preset.data, null, 2),
  }));
  return {
    id: createId(),
    name: starter.name,
    subject: starter.subject,
    body: starter.body,
    partials: { ...starter.partials },
    presets,
    activePresetId: presets[0].id,
    inlineCss: false,
  };
}
