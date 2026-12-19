import mongoose from "mongoose";
const { Schema } = mongoose;
const sub = (fields) => new Schema(fields, { _id: false });
const service = sub({
  id: { type: String, required: true },
  name: { type: String, required: true },
  category: { type: String, required: true },
  criticality: { type: Number, min: 1, max: 3, required: true },
  dependencies: [String],
  x: Number,
  y: Number,
});
const event = sub({
  status: {
    type: String,
    enum: ["Open", "In Progress", "Resolved"],
    required: true,
  },
  at: { type: String, required: true },
});
const incident = sub({
  id: { type: String, required: true },
  serviceId: { type: String, required: true },
  title: { type: String, required: true, maxlength: 100 },
  description: { type: String, required: true, maxlength: 500 },
  kind: { type: String, enum: ["reported", "simulation"], required: true },
  status: {
    type: String,
    enum: ["Open", "In Progress", "Resolved"],
    required: true,
  },
  createdAt: { type: String, required: true },
  updatedAt: { type: String, required: true },
  events: [event],
});
const deployment = sub({
  id: { type: String, required: true },
  serviceId: { type: String, required: true },
  version: { type: String, required: true, maxlength: 40 },
  note: { type: String, required: true, maxlength: 300 },
  createdAt: { type: String, required: true },
});
const schema = new Schema(
  {
    _id: String,
    services: [service],
    incidents: [incident],
    deployments: [deployment],
    revision: { type: Number, default: 0 },
  },
  { versionKey: false },
);
export const Workspace = mongoose.model("Workspace", schema);
