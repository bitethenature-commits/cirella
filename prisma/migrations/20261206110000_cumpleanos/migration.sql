-- «Mi energía»: los datos propios guardados con la casilla que incluye la felicitación de cumpleaños.
-- Los que ya estaban se guardaron con la casilla que solo hablaba de las cartas: sin felicitación hasta que se vuelvan a guardar.
ALTER TABLE "BirthProfile" ADD COLUMN "birthdayConsent" BOOLEAN NOT NULL DEFAULT false;
