// The same construction drawing connects sign-in and the first workspace.
export function Blueprint() {
  return (
    <svg
      className="blueprint"
      viewBox="0 0 480 262"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
        <g opacity=".22" strokeDasharray="4 5">
          <path d="M37 239 420 55M67 71l364 170M110 32v203m217-224v215M228 45v215M30 175l176 82M287 257l181-86" />
        </g>
        <g opacity=".52">
          <path d="M14 207l284-137 174 81M52 180l162 77 218-104M0 174l182 86M259 260l219-105" />
          <path d="M60 186v-58l42-20 27 13v63m-27-76v58M382 156v-67l22-10 34 16v57m-34-73v72" />
        </g>
        <g stroke="#ffc17a" strokeWidth="1.5">
          <path d="M342 167V39h13v128M175 47h229V36H175zM278 36l70-30 47 30M342 36l6-30 7 30M399 47v15h-23V47M228 47v28l-5 5 5 4 5-4" />
          <path
            d={Array.from(
              { length: 10 },
              (_, i) => 'M342 ' + (48 + i * 12) + 'l13 12m0-12-13 12',
            ).join(' ')}
          />
          <path
            d={Array.from(
              { length: 13 },
              (_, i) => 'M' + (175 + 17 * i) + ' 47l8.5-11 8.5 11',
            ).join(' ')}
          />
          <path fill="#ffc17a" d="M326 47h17v15h-17z" />
        </g>
        <g strokeWidth="1.45">
          <path fill="#11463f" d="M107 183V119l98-47 107 50v64l-97 48z" />
          <path fill="#206357" d="M107 119l108 51v64l-108-51z" />
          <path fill="#377869" d="m107 119 98-47 107 50-97 48z" />
          <path d="M205 72v65m-98 46 98-46 107 49" opacity=".37" />
          {[0, 1, 2].map((i) => (
            <g key={i} transform={'translate(0 ' + i * 22 + ')'}>
              <path d="m107 119 108 51 97-48v4l-97 48-108-51z" fill="#6ba899" />
              {[0, 1, 2, 3, 4].map((j) => (
                <path
                  key={j}
                  d={
                    'M' +
                    (111 + j * 24) +
                    ' ' +
                    (125 + j * 11.3) +
                    'v17 M' +
                    (220 + j * 22) +
                    ' ' +
                    (172 - j * 11) +
                    'v17'
                  }
                />
              ))}
            </g>
          ))}
          <path d="M215 170v64M107 119V96m25 35v-23m25 35v-23m29 36v-23m29 37v-23m25 11v-23m24 11v-23m24 11v-23m24 11V99M107 96l108 51 97-48-107-50-98 47zm98-47v23m-49 1v23m98-24v23" />
          <path d="m107 96 108 51 97-48m-156-26 108 50M254 72l-97 48" opacity=".65" />
          <path fill="#256858" d="m77 199 30-15 38 18v12l-30 15-38-18z" />
          <path d="m77 199 38 18 30-15m-30 15v12" />
          <path d="M341 167l13 6 13-6-12-6m-15 12 14 7 14-7v-6m-14 6v7" />
        </g>
        <g strokeWidth="1.2">
          {[
            [56, 198],
            [374, 198],
            [405, 183],
          ].map(([x, y]) => (
            <g key={x} transform={'translate(' + x + ' ' + y + ')'}>
              <path fill="#195949" d="M0-49Q-24-9 0-10Q24-9 0-49Z" />
              <path d="M0 0v-32m0 15-6-6m6 2 6-7" />
            </g>
          ))}
        </g>
      </g>
    </svg>
  )
}
