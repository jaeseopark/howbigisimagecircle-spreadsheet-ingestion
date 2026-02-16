
import { MANUFACTURERS } from "./manufacturers";
import { MOUNTS } from "./mounts";

import { z } from "zod";


export const SanitizedLensDataSchema = z.object({
    name: z.string(),

    manufacturer: z.string(),
    focalLength: z.number(),
    /**
     * only applicable to zoom lenses, e.g. "24-70mm". For such lenses, this should be the maximum focal length (e.g. 70 for a "24-70mm" lens). For prime lenses, this field should be left blank.
     */
    maxFocalLength: z.number().optional(),
    /**
     * maximum aperture of the lens. For zoom lenses with variable aperture, this should be the maximum (smallest f number) aperture. For example, for a "24-70mm f/2.8-4" lens, this should be 2.8, and the secondMaxAperture field should be 4.
     */
    maxAperture: z.number().optional(),
    /**
     * only applicable to zoom lenses with variable aperture, e.g. "24-70mm f/2.8-4". For such lenses, this should be the maximum aperture at the maximum focal length (e.g. 4 in the example). For prime lenses or zoom lenses with constant aperture, this field should be left blank.
     */
    secondMaxAperture: z.number().optional(),
});

// Derive JSON schema from Zod v4 natively
const schema = SanitizedLensDataSchema.toJSON();

export type SanitizedLensData = z.infer<typeof SanitizedLensDataSchema>;

export const breakdownLensString = async (raw: string): Promise<SanitizedLensData & {
    originalName: string;
}> => {
    /**
      * use google gemini integration to breakdown the raw string into structured data.
      */
    const systemInstruction = `You are an expert photography equipment data parser. Your task is to parse a raw lens name string into structured data. The raw string may contain the lens name, manufacturer, focal length, maximum aperture, and other relevant information. The output should be a JSON object with the following fields:
- name: The full name of the lens.
- manufacturer: The brand or company that makes the lens (if identifiable).
- focalLength: The focal length of the lens (e.g., "50mm", "24-70mm").
- maxFocalLength: The maximum focal length for zoom lenses (e.g., "70mm" for a "24-70mm" lens).
- aperture: The maximum aperture of the lens (e.g., "f/1.8", "f/2.8").

* Following are the manufacturers you should look out for when identifying the manufacturer field. If the manufacturer cannot be confidently identified, leave that field blank: ${MANUFACTURERS.map(({ name }) => name).join(', ')}.

* Similarly, some well known lens mounts are: ${MOUNTS.map(({ name }) => name).join(', ')}.

* Some focal lengths use letter o immediately following a numeric character. This needs to be replaced with the number 0. For example, "5o" should be parsed as "50".`;

    const response = await fetch('https://api.gemini.google.com/v1/generateContent', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            // include authentication headers as needed
        },
        body: JSON.stringify({
            model: 'gemini-2.0-flash',
            systemInstruction,
            input: raw,
            schema, // pass the JSON schema to the API
        }),
    });

    return {
        originalName: raw,
        ...(await response.json()) as SanitizedLensData
    }
}
