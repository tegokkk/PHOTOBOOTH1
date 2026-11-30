import type { NextApiRequest, NextApiResponse } from "next";
import app from "@/server/app";

export const config = {
  api: {
    bodyParser: false,
    externalResolver: true,
    responseLimit: false,
  },
};

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return (app as (req: NextApiRequest, res: NextApiResponse) => void)(req, res);
}
