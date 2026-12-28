FROM node:22-alpine AS build

WORKDIR /repo/Optsuite_Web/frontend

COPY Optsuite_Web/frontend/package.json Optsuite_Web/frontend/package-lock.json ./
RUN npm ci

COPY Optsuite_Web/frontend ./
COPY USAF_registration_method/usaf_registration_reader.py USAF_registration_method/usaf_exposure.py USAF_registration_method/USAF1951_G2-G7_0.5um_px.* /repo/USAF_registration_method/
COPY USAF_matched_filter_reader/group_digits.py USAF_matched_filter_reader/generate_usaf_target.py /repo/USAF_matched_filter_reader/

ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL} \
    VITE_SUPABASE_PUBLISHABLE_KEY=${VITE_SUPABASE_PUBLISHABLE_KEY}

RUN npm run build

FROM nginx:alpine

COPY Optsuite_Web/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/Optsuite_Web/frontend/dist /usr/share/nginx/html

EXPOSE 80
